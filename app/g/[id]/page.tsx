import { Suspense } from "react";

// Shared game page. Implemented in Phase 6.
async function SharedGame({ params }: { params: PageProps<"/g/[id]">["params"] }) {
  const { id } = await params;
  return <p>Shared game {id} (coming soon)</p>;
}

export default function SharedGamePage({ params }: PageProps<"/g/[id]">) {
  return (
    <main className="p-8">
      <Suspense fallback={<p>Loading…</p>}>
        <SharedGame params={params} />
      </Suspense>
    </main>
  );
}
