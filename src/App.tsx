import { RouterProvider } from "react-router-dom";
import { router } from "./routes/Routes";

// Pages are lazy-loaded with their own <Suspense> fallback (see Routes.tsx), so no router-level fallback is needed.
export default function App() {
  return <RouterProvider router={router} />;
}
