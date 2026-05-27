import Link from 'next/link';

export default function Navbar() {
  return (
    <nav className="shadow-md bg-blue-800">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 justify-between">
          <div className="flex">
            <div className="flex flex-shrink-0 items-center">
              <Link href="/" className="text-xl font-bold text-white flex items-center space-x-2">
                <span>Draft Giraffe</span>
                <img src="/giraffe.svg" alt="Giraffe Logo" className="h-8 w-auto ml-2" />
              </Link>
            </div>
          </div>
          <div className="hidden sm:ml-6 sm:flex sm:items-center sm:space-x-8">
            <Link href="/rankings" className="inline-flex items-center border-b-2 border-transparent px-1 pt-1 text-sm font-medium text-gray-50 hover:border-gray-300 hover:text-gray-200">
              Player Rankings
            </Link>
            <Link href="/historic" className="inline-flex items-center border-b-2 border-transparent px-1 pt-1 text-sm font-medium text-gray-50 hover:border-gray-300 hover:text-gray-200">
              Historical Data
            </Link>
          </div>
        </div>
      </div>
    </nav>
  );
}
