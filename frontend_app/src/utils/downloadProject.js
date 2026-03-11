import JSZip from "jszip";

/**
 * Downloads a project as a ZIP file.
 *
 * @param {Array<{ path: string, content: string }>} files - List of files to include in the ZIP.
 * @param {{ prompt?: string, historyId?: string }} options
 *   - prompt: Optional user prompt, used to derive the ZIP filename.
 *   - historyId: Optional history / project id, used as a fallback for the filename.
 */
export async function downloadProject(files, { prompt, historyId } = {}) {
  if (!files || !Array.isArray(files) || files.length === 0) {
    throw new Error("No files to download. Generate a project first.");
  }

  const zip = new JSZip();

  // Add generated project files
  files.forEach((file) => {
    if (!file || !file.path) return;
    const content = file.content ?? "";
    zip.file(file.path, content);
  });

  // Static + dynamic README content
  const readmeContent = `# Generated Project

This project was generated automatically.



## Instructions
1. Install dependencies
2. Configure environment variables if required
3. Run the project using the appropriate command



Happy Coding 🚀
`;

  // Always include / overwrite README.md at root
  zip.file("README.md", readmeContent);

  // Generate ZIP filename
  const baseName =
    (prompt && prompt.replace(/[^a-zA-Z0-9_-]/g, "_").substring(0, 40)) ||
    historyId ||
    "project";

  // Generate and download ZIP
  const blob = await zip.generateAsync({ type: "blob" });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = `${baseName}.zip`;
  a.click();

  URL.revokeObjectURL(url);
}