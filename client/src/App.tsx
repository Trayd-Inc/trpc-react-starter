import { trpc } from "./utils/trpc";
import logo from "./logo-dark-blue.png";

function App() {
  const hello = trpc.hello.useQuery();

  return (
    <div className="min-h-screen bg-white flex items-center justify-center">
      <div className="text-center">
        <h1 className="text-4xl font-bold text-gray-900 mb-4">
          {hello.data?.greeting ?? "Loading..."}
        </h1>
        <p className="text-gray-400 mb-8">
          tRPC + React + Prisma
        </p>
        <img src={logo} alt="Trayd logo" className="mx-auto h-8" />
      </div>

    </div>
  );
}

export default App;
