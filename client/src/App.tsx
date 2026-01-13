import { trpc } from "./utils/trpc";

function App() {
  const hello = trpc.hello.useQuery({ name: "tRPC" });

  return (
    <div className="min-h-screen bg-gray-900 flex items-center justify-center">
      <div className="text-center">
        <h1 className="text-4xl font-bold text-white mb-4">
          {hello.data?.greeting ?? "Loading..."}
        </h1>
        <p className="text-gray-400">
          tRPC + React + Prisma starter
        </p>
      </div>
    </div>
  );
}

export default App;
