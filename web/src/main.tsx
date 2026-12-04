import "@fontsource-variable/inter";
import "./index.css";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, Link, RouterProvider } from "react-router-dom";

import { Layout } from "./components/Layout";
import { ApiError } from "./lib/api";
import { HomePage } from "./pages/HomePage";
import { SearchPage } from "./pages/SearchPage";
import { ShowPage } from "./pages/ShowPage";
import { SubmitPage } from "./pages/SubmitPage";

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 5 * 60_000, refetchOnWindowFocus: false, retry: (n, err) => !(err instanceof ApiError && err.status < 500) && n < 2 } },
});

const router = createBrowserRouter([{
  element: <Layout />,
  children: [
    { path: "/", element: <HomePage /> },
    { path: "/search", element: <SearchPage /> },
    { path: "/show/:id", element: <ShowPage /> },
    { path: "/submit", element: <SubmitPage /> },
    { path: "*", element: <p className="text-zinc-400">Nothing here. <Link className="text-amber-300" to="/">Go home</Link></p> },
  ],
}]);

createRoot(document.getElementById("root")!).render(
  <StrictMode><QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider></StrictMode>,
);
