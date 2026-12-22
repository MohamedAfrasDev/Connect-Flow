export default async function EditorPlaceholder({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <>
      <h1>Workflow {id}</h1>
      <div className="card">
        <p className="muted">The visual editor arrives in milestone M3.</p>
      </div>
    </>
  );
}
