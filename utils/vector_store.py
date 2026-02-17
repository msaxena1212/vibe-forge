import chromadb
from chromadb.utils import embedding_functions
import os
from typing import List, Dict, Any, Optional
import uuid
import re
import traceback
import hashlib


class CodeStore:
    """
    ChromaDB Cloud-backed code file storage.

    Each project gets its own collection (named by project_id).
    Each document in the collection is one code file:
      - document  = file content
      - metadata  = { path, language, agent, project_id }
      - id        = deterministic hash from project_id + path
    """

    def __init__(self):
        self.client = None
        self.embedding_fn = None
        self.active = False
        self._is_cloud = False
        self._init_client()

    def _init_client(self):
        try:
            api_key = os.getenv("CHROMA_API_KEY")
            tenant = os.getenv("CHROMA_TENANT")
            database = os.getenv("CHROMA_DATABASE")

            if api_key:
                self.client = chromadb.CloudClient(
                    tenant=tenant,
                    database=database,
                    api_key=api_key
                )
                self._is_cloud = True
                print("[CodeStore] Connected to ChromaDB Cloud")
            else:
                self.client = chromadb.PersistentClient(path="./.chroma_db")
                print("[CodeStore] Using local ChromaDB (no CHROMA_API_KEY set)")

            # For code storage we DON'T need semantic embeddings —
            # we store code as documents and retrieve by metadata (path).
            # Using default embedding is simpler and avoids API call issues.
            # Semantic search is a bonus, not the primary use case.
            self.embedding_fn = embedding_functions.DefaultEmbeddingFunction()
            print("[CodeStore] Using default embeddings (all-MiniLM-L6-v2)")

            # Verify the embedding function works with a test string
            try:
                test_embed = self.embedding_fn(["hello world test"])
                if test_embed and len(test_embed) > 0 and len(test_embed[0]) > 0:
                    print(f"[CodeStore] Embedding test PASSED (dim={len(test_embed[0])})")
                else:
                    print("[CodeStore] WARNING: Embedding test returned empty result")
            except Exception as embed_err:
                print(f"[CodeStore] WARNING: Embedding test FAILED: {embed_err}")
                traceback.print_exc()

            # Verify the client works by listing collections
            try:
                collections = self.client.list_collections()
                print(f"[CodeStore] Client verified — connection works ({len(collections)} existing collections)")
            except Exception as verify_err:
                print(f"[CodeStore] WARNING: Client connection test failed: {verify_err}")
                traceback.print_exc()

            self.active = True
        except Exception as e:
            print(f"[CodeStore] Initialization FAILED: {e}")
            traceback.print_exc()
            self.active = False

    def _collection_name(self, project_id: str) -> str:
        """
        ChromaDB collection names: 3-63 chars, start/end with alphanumeric,
        only alphanumeric, underscores, hyphens allowed.
        """
        # Use a short hash if the project_id is too long
        clean = project_id.replace("-", "")[:40]
        name = f"p{clean}"
        # Ensure only valid chars
        name = re.sub(r'[^a-zA-Z0-9_-]', '', name)
        # Ensure starts and ends with alphanumeric
        name = name.strip('_-')
        if len(name) < 3:
            name = "proj" + name
        if len(name) > 63:
            name = name[:63].rstrip('_-')
        return name

    def _file_id(self, project_id: str, path: str) -> str:
        """Deterministic, safe ID for a file. Uses hash to avoid special chars."""
        raw = f"{project_id}/{path}"
        return hashlib.sha256(raw.encode()).hexdigest()[:32]

    def _get_collection(self, project_id: str):
        """Get or create a collection for a project."""
        if not self.active or not self.client:
            print("[CodeStore] _get_collection: not active or no client")
            return None
        try:
            col_name = self._collection_name(project_id)
            # Cloud: don't pass HNSW metadata (server-managed)
            # Local: can pass it but not required
            collection = self.client.get_or_create_collection(
                name=col_name,
                embedding_function=self.embedding_fn
            )
            return collection
        except Exception as e:
            print(f"[CodeStore] FAILED to get/create collection for project {project_id}: {e}")
            traceback.print_exc()
            return None

    def _is_binary(self, path: str) -> bool:
        """Check if a file extension indicates a binary asset."""
        binary_extensions = {
            '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico',
            '.pdf', '.zip', '.tar', '.gz', '.mp4', '.mov', '.avi',
            '.mp3', '.wav', '.woff', '.woff2', '.ttf', '.eot'
        }
        _, ext = os.path.splitext(path.lower())
        return ext in binary_extensions

    # ----------------------------------------------------------------
    # Project-level file operations
    # ----------------------------------------------------------------

    def save_project_files(self, project_id: str, files: Dict[str, Any]):
        """
        Save all files for a project to ChromaDB.
        Each file becomes a document with its path as metadata.
        Uses upsert to handle both create and update.
        """
        if not self.active:
            print("[CodeStore] save_project_files: store not active, skipping")
            return
        if not files:
            print("[CodeStore] save_project_files: no files to save")
            return

        collection = self._get_collection(project_id)
        if not collection:
            print(f"[CodeStore] save_project_files: could not get collection for {project_id}")
            return

        ids = []
        documents = []
        metadatas = []

        for path, file_data in files.items():
            content = file_data.get("content", "") if isinstance(file_data, dict) else str(file_data)
            if not content.strip():
                continue

            # Binary asset handling: Don't index large binary content as text
            # ALSO: Limit size to avoid ChromaDB Cloud quota (16KB)
            MAX_INDEX_SIZE = 12000 # 12KB safe limit

            if self._is_binary(path):
                content = f"[BINARY ASSET: {path}]"
            elif len(content.encode('utf-8')) > MAX_INDEX_SIZE:
                content = f"[LARGE FILE: {path}] content truncated for indexing. size: {len(content.encode('utf-8'))} bytes."

            language = path.split('.')[-1] if '.' in path else 'text'
            agent = file_data.get("lastEditedBy", "unknown") if isinstance(file_data, dict) else "unknown"

            ids.append(self._file_id(project_id, path))
            documents.append(content)
            metadatas.append({
                "path": path,
                "language": language,
                "agent": agent,
                "project_id": project_id
            })

        if not ids:
            print("[CodeStore] save_project_files: all files were empty, nothing to save")
            return

        try:
            # ChromaDB has batch size limits — process in chunks of 20
            batch_size = 20
            for i in range(0, len(ids), batch_size):
                batch_ids = ids[i:i + batch_size]
                batch_docs = documents[i:i + batch_size]
                batch_meta = metadatas[i:i + batch_size]
                collection.upsert(
                    ids=batch_ids,
                    documents=batch_docs,
                    metadatas=batch_meta
                )
                print(f"[CodeStore] Upserted batch {i // batch_size + 1} ({len(batch_ids)} files)")
            # Verify: count documents after save
            saved_count = collection.count()
            print(f"[CodeStore] SAVED {len(ids)} files for project {project_id} to collection '{self._collection_name(project_id)}' (verified count: {saved_count})")
        except Exception as e:
            print(f"[CodeStore] save_project_files FAILED: {e}")
            traceback.print_exc()

    def load_project_files(self, project_id: str) -> Dict[str, Any]:
        """
        Load all files for a project from ChromaDB.
        Returns dict in the same format as state["files"].
        """
        if not self.active:
            return {}

        collection = self._get_collection(project_id)
        if not collection:
            return {}

        try:
            count = collection.count()
            print(f"[CodeStore] Collection '{self._collection_name(project_id)}' has {count} documents")
            if count == 0:
                return {}

            results = collection.get(
                include=["documents", "metadatas"]
            )

            files = {}
            if results and results["ids"]:
                for i in range(len(results["ids"])):
                    metadata = results["metadatas"][i] if results["metadatas"] else {}
                    path = metadata.get("path", f"unknown_{i}")
                    content = results["documents"][i] if results["documents"] else ""
                    files[path] = {
                        "content": content,
                        "language": metadata.get("language", "text"),
                        "lastEditedBy": metadata.get("agent", "unknown")
                    }

            print(f"[CodeStore] Loaded {len(files)} files for project {project_id}")
            return files
        except Exception as e:
            print(f"[CodeStore] load_project_files FAILED: {e}")
            traceback.print_exc()
            return {}

    def save_single_file(self, project_id: str, path: str, content: str, agent: str = "unknown"):
        """Save or update a single file in the project's collection."""
        if not self.active:
            print(f"[CodeStore] save_single_file: not active, skipping {path}")
            return
        if not content or not content.strip():
            return

        collection = self._get_collection(project_id)
        if not collection:
            print(f"[CodeStore] save_single_file: no collection for {project_id}")
            return

        try:
            # Binary asset handling
            # ALSO: Limit size to avoid ChromaDB Cloud quota (16KB)
            MAX_INDEX_SIZE = 12000 # 12KB safe limit

            if self._is_binary(path):
                content = f"[BINARY ASSET: {path}]"
            elif len(content.encode('utf-8')) > MAX_INDEX_SIZE:
                content = f"[LARGE FILE: {path}] content truncated for indexing. size: {len(content.encode('utf-8'))} bytes."

            language = path.split('.')[-1] if '.' in path else 'text'
            file_id = self._file_id(project_id, path)
            collection.upsert(
                ids=[file_id],
                documents=[content],
                metadatas=[{
                    "path": path,
                    "language": language,
                    "agent": agent,
                    "project_id": project_id
                }]
            )
            print(f"[CodeStore] Saved file: {path} (id={file_id[:8]}...)")
        except Exception as e:
            print(f"[CodeStore] save_single_file FAILED for {path}: {e}")
            traceback.print_exc()

    def delete_project_files(self, project_id: str):
        """Delete the entire collection for a project."""
        if not self.active or not self.client:
            return
        try:
            name = self._collection_name(project_id)
            self.client.delete_collection(name)
            print(f"[CodeStore] Deleted collection '{name}' for project {project_id}")
        except Exception as e:
            print(f"[CodeStore] delete_project_files: {e}")

    # ----------------------------------------------------------------
    # Semantic search across a project's code
    # ----------------------------------------------------------------

    def search_project(self, project_id: str, query: str, n_results: int = 5) -> List[Dict[str, Any]]:
        """Semantic search within a project's codebase."""
        if not self.active:
            return []

        collection = self._get_collection(project_id)
        if not collection:
            return []

        try:
            c = collection.count()
            if c == 0:
                return []

            results = collection.query(
                query_texts=[query],
                n_results=min(n_results, c)
            )

            formatted = []
            if results["documents"]:
                for i in range(len(results["documents"][0])):
                    formatted.append({
                        "content": results["documents"][0][i],
                        "metadata": results["metadatas"][0][i] if results["metadatas"] else {},
                        "id": results["ids"][0][i],
                        "distance": results["distances"][0][i] if results["distances"] else None
                    })
            return formatted
        except Exception as e:
            print(f"[CodeStore] search_project failed: {e}")
            return []

    def count(self, project_id: str) -> int:
        """Count files in a project's collection."""
        if not self.active:
            return 0
        collection = self._get_collection(project_id)
        if not collection:
            return 0
        try:
            return collection.count()
        except Exception:
            return 0


# ----------------------------------------------------------------
# Legacy VectorStore wrapper (for planner backward compatibility)
# ----------------------------------------------------------------

class VectorStore:
    """
    Backward-compatible wrapper for planner's global semantic search.
    """

    def __init__(self, collection_name: str = "codebase_index", persist_directory: str = "./.chroma_db"):
        self._store = code_store
        self._collection_name = collection_name
        self.active = self._store.active
        self.collection = None
        if self.active and self._store.client:
            try:
                self.collection = self._store.client.get_or_create_collection(
                    name=collection_name,
                    embedding_function=self._store.embedding_fn
                )
            except Exception as e:
                print(f"[VectorStore] Failed to get collection: {e}")
                self.active = False

    def add_documents(self, documents: List[str], metadatas: List[Dict[str, Any]], ids: Optional[List[str]] = None):
        if not self.active or not self.collection:
            return
        try:
            if not ids:
                ids = [str(uuid.uuid4()) for _ in documents]
            self.collection.add(documents=documents, metadatas=metadatas, ids=ids)
        except Exception as e:
            print(f"[VectorStore] add_documents failed: {e}")

    def search(self, query: str, n_results: int = 5) -> List[Dict[str, Any]]:
        if not self.active or not self.collection:
            return []
        try:
            if self.collection.count() == 0:
                return []
            results = self.collection.query(query_texts=[query], n_results=n_results)
            formatted = []
            if results["documents"]:
                for i in range(len(results["documents"][0])):
                    formatted.append({
                        "content": results["documents"][0][i],
                        "metadata": results["metadatas"][0][i] if results["metadatas"] else {},
                        "id": results["ids"][0][i],
                        "distance": results["distances"][0][i] if results["distances"] else None
                    })
            return formatted
        except Exception as e:
            print(f"[VectorStore] search failed: {e}")
            return []

    def delete_collection(self):
        if not self.active or not self._store.client:
            return
        try:
            self._store.client.delete_collection(self._collection_name)
        except Exception as e:
            print(f"[VectorStore] delete_collection failed: {e}")

    def count(self):
        if not self.active or not self.collection:
            return 0
        try:
            return self.collection.count()
        except Exception:
            return 0


# Singleton instance
code_store = CodeStore()
