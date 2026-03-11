import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { HISTORY_ID } from "../services/LoginService";
import { CodePreview } from "./CodePreview";

export default function SharePage() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchShared = async () => {
      try {
        const res = await HISTORY_ID(id);
        setData(res.data.data);
      } catch (err) {
        console.error(err);
        setError("Invalid or expired share link");
      } finally {
        setLoading(false);
      }
    };

    fetchShared();
  }, [id]);

  if (loading) {
    return (
      <div className="h-screen flex items-center justify-center text-white">
        Loading shared component...
      </div>
    );
  }

  if (error) {
    return (
      <div className="h-screen flex items-center justify-center text-red-400">
        {error}
      </div>
    );
  }

  return (
    <>
        <CodePreview code={data.code} />
    </>
  );
}
