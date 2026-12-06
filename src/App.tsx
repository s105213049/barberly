import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import {
  createBrowserRouter,
  Link,
  Outlet,
  RouterProvider,
  ScrollRestoration,
  useRouteError,
  type RouteObject,
} from "react-router-dom";
import { AuthProvider } from "@/components/AuthProvider";
import { RequireAuth } from "@/components/RequireAuth";
import { RequireShop } from "@/components/RequireShop";
import { RequireAdmin } from "@/components/RequireAdmin";
import Home from "@/pages/Home";
import Login from "@/pages/Login";
import Barbers from "@/pages/Barbers";
import BarberDetail from "@/pages/BarberDetail";
import MyBookings from "@/pages/MyBookings";
import BookingSuccess from "@/pages/BookingSuccess";
import { Toaster } from "@/components/ui/sonner";
import ShopSetup from "@/pages/ShopSetup";
import ShopBookings from "@/pages/ShopBookings";
import ShopEarnings from "@/pages/ShopEarnings";
import AdminPayouts from "@/pages/AdminPayouts";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent() {
  const error = useRouteError();
  console.error(error);
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => window.location.reload()}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

function RootLayout() {
  return (
    <AuthProvider>
      <ScrollRestoration />
      <Outlet />
      <Toaster position="top-center" />
    </AuthProvider>
  );
}

// Routes: public /, /login, /barbers, /barbers/:id; signed-in /bookings, /bookings/success;
// shop-only /shop, /shop/bookings and /shop/earnings; admin-only /admin/payouts.
// Everything else renders the 404 page.
export const routes: RouteObject[] = [
  {
    element: <RootLayout />,
    errorElement: <ErrorComponent />,
    children: [
      { path: "/", element: <Home /> },
      { path: "/login", element: <Login /> },
      { path: "/barbers", element: <Barbers /> },
      { path: "/barbers/:id", element: <BarberDetail /> },
      {
        path: "/bookings",
        element: (
          <RequireAuth>
            <MyBookings />
          </RequireAuth>
        ),
      },
      {
        path: "/bookings/success",
        element: (
          <RequireAuth>
            <BookingSuccess />
          </RequireAuth>
        ),
      },
      {
        path: "/shop",
        element: (
          <RequireShop>
            <ShopSetup />
          </RequireShop>
        ),
      },
      {
        path: "/shop/bookings",
        element: (
          <RequireShop>
            <ShopBookings />
          </RequireShop>
        ),
      },
      {
        path: "/shop/earnings",
        element: (
          <RequireShop>
            <ShopEarnings />
          </RequireShop>
        ),
      },
      {
        path: "/admin/payouts",
        element: (
          <RequireAdmin>
            <AdminPayouts />
          </RequireAdmin>
        ),
      },
      { path: "*", element: <NotFoundComponent /> },
    ],
  },
];

const router = createBrowserRouter(routes);

export default function App() {
  const [queryClient] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}
