import chromadb
from chromadb.utils import embedding_functions
import os
from typing import List, Dict, Any, Optional
import uuid

class VectorStore:
    def __init__(self, persist_directory: str = "./.chroma_db"):
        try:
            host = os.getenv("CHROMA_HOST")
            api_key = os.getenv("CHROMA_API_KEY")
            tenant = os.getenv("CHROMA_TENANT", "default_tenant")
            database = os.getenv("CHROMA_DATABASE", "default_database")

            if host:
                print(f"[VectorStore] Connecting to hosted Chroma at {host}")
                self.client = chromadb.HttpClient(
                    host=host,
                    tenant=tenant,
                    database=database,
                    headers={"X-Chroma-Token": api_key} if api_key else None,
                    ssl=True if "trychroma.com" in host else False
                )
            else:
                self.client = chromadb.PersistentClient(path=persist_directory)

            self.embedding_fn = embedding_functions.DefaultEmbeddingFunction()
            self.active = True
        except Exception as e:
            print(f"[VectorStore] Initialization failed: {e}")
            self.active = False

    def _get_collection(self, name: str):
        if not self.active: return None
        return self.client.get_or_create_collection(
            name=name,
            embedding_function=self.embedding_fn
        )

    def add_documents(self, documents: List[str], metadatas: List[Dict[str, Any]], ids: Optional[List[str]] = None, collection_name: str = "codebase_index"):
        """
        Add documents to a specific collection.
        """
        if not self.active: return
        collection = self._get_collection(collection_name)
        if not collection: return

        try:
            if not ids:
                ids = [str(uuid.uuid4()) for _ in documents]
                
            collection.add(
                documents=documents,
                metadatas=metadatas,
                ids=ids
            )
        except Exception as e:
            print(f"[VectorStore] add_documents ({collection_name}) failed: {e}")

    def search(self, query: str, n_results: int = 5, collection_name: str = "codebase_index") -> List[Dict[str, Any]]:
        """
        Search for relevant documents in a specific collection.
        """
        if not self.active: return []
        collection = self._get_collection(collection_name)
        if not collection or collection.count() == 0: return []

        try:
            results = collection.query(
                query_texts=[query],
                n_results=n_results
            )
            
            # Format results
            formatted_results = []
            if results["documents"]:
                for i in range(len(results["documents"][0])):
                    formatted_results.append({
                        "content": results["documents"][0][i],
                        "metadata": results["metadatas"][0][i] if results["metadatas"] else {},
                        "id": results["ids"][0][i],
                        "distance": results["distances"][0][i] if results["distances"] else None
                    })
                    
            return formatted_results
        except Exception as e:
            print(f"[VectorStore] search failed: {e}")
            return []

    def delete_collection(self, collection_name: str = "codebase_index"):
        """
        Delete a specific collection safely.
        """
        if not self.active: return
        try:
            self.client.delete_collection(collection_name)
        except Exception as e:
            print(f"[VectorStore] delete_collection ({collection_name}) failed: {e}")

    def count(self, collection_name: str = "codebase_index"):
        if not self.active: return 0
        collection = self._get_collection(collection_name)
        if not collection: return 0
        try:
            return collection.count()
        except Exception as e:
            return 0
