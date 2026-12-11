// Main draw + play screen. Drawing canvas arrives in Phase 2.
export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-8">
      <h1 className="text-4xl font-bold">Doodle Arcade</h1>
      <p className="text-lg">Draw anything. Play it 10 seconds later.</p>
    </main>
  );
}
