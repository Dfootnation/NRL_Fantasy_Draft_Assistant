import Link from "next/link";
import TopPlayersTable from "../components/TopPlayersTable";
import DraftInitialization from "../components/DraftInitialization";

export default function Dashboard() {
  return (
    <div className="min-h-screen bg-gray-50">
      {/* Content */}
      <main className="mx-auto max-w-7xl px-6 py-6">
        {/* Top Players Table */}
        <div>
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-2xl font-extrabold text-gray-900 mb-0">
              Top Players
            </h2>
            <Link href="/rankings">
              <button className="rounded-lg bg-blue-600 px-4 py-2 text-white font-medium hover:bg-blue-700">
                View All Players
              </button>
            </Link>
          </div>
          <TopPlayersTable />
        </div>

        {/* Draft Initialization */}
        <div className="mt-10 mb-20">
          <h2 className="text-2xl font-extrabold text-gray-900 mb-4">
            Simulate Draft
          </h2>
          <DraftInitialization />
        </div>
      </main>

      {/* Footer */}
      <footer className="fixed bottom-0 left-0 w-full border-t bg-white z-50">
        <div className="mx-auto max-w-6xl px-6 py-4 text-center text-sm text-gray-500">
          © {new Date().getFullYear()} NRL Fantasy AI
        </div>
      </footer>
    </div>
  );
}
