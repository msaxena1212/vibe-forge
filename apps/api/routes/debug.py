from fastapi import APIRouter
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from apps.api.workflow_runner import stream_generator_wrapper

router = APIRouter()

class DebugRequest(BaseModel):
    error: str
    project_id: str
    files: list[str] = []

@router.post("/")
async def debug_project(request: DebugRequest):
    """
    Endpoint for Auto-Fix / Debugging.
    Directly invokes the 'debugger' agent to fix reported errors.
    """
    return StreamingResponse(
        stream_generator_wrapper(
            intent=request.error,
            project_id=request.project_id,
            entry_point="debugger"
        ),
        media_type="application/x-ndjson"
    )


@router.get("/chromadb")
async def chromadb_diagnostic():
    """
    End-to-end diagnostic for ChromaDB.
    Tests: connection, collection create, embed, upsert, retrieve, delete.
    """
    import traceback
    results = {"steps": [], "success": False}

    try:
        from utils.vector_store import code_store

        # Step 1: Check client status
        results["steps"].append({
            "step": "client_status",
            "active": code_store.active,
            "is_cloud": code_store._is_cloud,
            "has_client": code_store.client is not None,
            "has_embedding_fn": code_store.embedding_fn is not None
        })
        if not code_store.active:
            results["steps"].append({"step": "ABORT", "reason": "CodeStore not active"})
            return results

        # Step 2: Test embedding
        try:
            test_embed = code_store.embedding_fn(["diagnostic test string"])
            embed_dim = len(test_embed[0]) if test_embed and len(test_embed) > 0 else 0
            results["steps"].append({"step": "embedding_test", "ok": True, "dim": embed_dim})
        except Exception as e:
            results["steps"].append({"step": "embedding_test", "ok": False, "error": str(e)})
            return results

        # Step 3: Create test collection
        test_project_id = "__diagnostic_test__"
        col_name = code_store._collection_name(test_project_id)
        try:
            collection = code_store.client.get_or_create_collection(
                name=col_name,
                embedding_function=code_store.embedding_fn
            )
            results["steps"].append({"step": "create_collection", "ok": True, "name": col_name})
        except Exception as e:
            results["steps"].append({"step": "create_collection", "ok": False, "error": str(e), "traceback": traceback.format_exc()})
            return results

        # Step 4: Upsert a test document
        try:
            collection.upsert(
                ids=["diag_test_001"],
                documents=["function hello() { return 'world'; }"],
                metadatas=[{"path": "test.js", "language": "js", "agent": "diagnostic", "project_id": test_project_id}]
            )
            results["steps"].append({"step": "upsert", "ok": True})
        except Exception as e:
            results["steps"].append({"step": "upsert", "ok": False, "error": str(e), "traceback": traceback.format_exc()})
            return results

        # Step 5: Verify count
        try:
            count = collection.count()
            results["steps"].append({"step": "count_after_upsert", "ok": count >= 1, "count": count})
        except Exception as e:
            results["steps"].append({"step": "count_after_upsert", "ok": False, "error": str(e)})

        # Step 6: Retrieve the document
        try:
            retrieved = collection.get(ids=["diag_test_001"], include=["documents", "metadatas"])
            has_doc = bool(retrieved and retrieved["ids"] and len(retrieved["ids"]) > 0)
            doc_content = retrieved["documents"][0] if has_doc else None
            results["steps"].append({"step": "retrieve", "ok": has_doc, "content_preview": doc_content[:50] if doc_content else None})
        except Exception as e:
            results["steps"].append({"step": "retrieve", "ok": False, "error": str(e)})

        # Step 7: List all collections (to see what exists)
        try:
            all_collections = code_store.client.list_collections()
            col_names = [c.name for c in all_collections] if all_collections else []
            results["steps"].append({"step": "list_collections", "ok": True, "collections": col_names})
        except Exception as e:
            results["steps"].append({"step": "list_collections", "ok": False, "error": str(e)})

        # Step 8: Clean up test collection
        try:
            code_store.client.delete_collection(col_name)
            results["steps"].append({"step": "cleanup", "ok": True})
        except Exception as e:
            results["steps"].append({"step": "cleanup", "ok": False, "error": str(e)})

        results["success"] = True

    except Exception as e:
        results["steps"].append({"step": "unexpected_error", "error": str(e), "traceback": traceback.format_exc()})

    return results
