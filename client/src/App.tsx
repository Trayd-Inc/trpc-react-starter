import { useState } from "react";
import { LoginPage } from "./pages/LoginPage";
import { SchedulePage } from "./pages/SchedulePage";

type Page = "login" | "schedule";

function App() {
  const [page, setPage] = useState<Page>("login");
  const [email, setEmail] = useState("");

  if (page === "schedule") {
    return <SchedulePage email={email} onLogout={() => setPage("login")} />;
  }

  return (
    <LoginPage
      onLogin={(e) => {
        setEmail(e);
        setPage("schedule");
      }}
    />
  );
}

export default App;
