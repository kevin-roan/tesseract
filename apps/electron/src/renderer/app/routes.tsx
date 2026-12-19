import { lazy, Suspense } from "react";
import { Navigate, useParams, type RouteObject } from "react-router";
import { DEFAULT_PAGE, ROUTE } from "../../shared/routes";
import { GalleryPage } from "../gallery/GalleryPage";
import { OnboardingShell } from "../onboarding/shell";
import { Shell } from "../shell/Shell";
import { useHostRuntime, useTrayStatus } from "./connection";
import { runtime } from "./runtime";
import { findPage } from "./registry/pages";

const DeviceWindow = lazy(() => import("../pages/device-window/DeviceWindow"));
const FloatingChat = lazy(() => import("../pages/floating-chat/FloatingChat"));
const ChatWindow = lazy(() => import("../pages/chat-window/ChatWindow"));

function PageRoute() {
  const { pageId = DEFAULT_PAGE } = useParams();
  const page = findPage(pageId);
  const host = useHostRuntime();
  if (!page || (host && page.sandboxOnly)) return <Navigate to={ROUTE.page(DEFAULT_PAGE)} replace />;
  const Component = page.component;
  return (
    <Suspense fallback={null}>
      <Component key={page.id} />
    </Suspense>
  );
}

function ShellRoute() {
  useTrayStatus();
  return <Shell />;
}

function RootRedirect() {
  return <Navigate to={runtime.windowKind === "onboarding" ? ROUTE.onboarding("welcome") : ROUTE.page(DEFAULT_PAGE)} replace />;
}

export const ROUTES: RouteObject[] = [
  { path: "/onboarding/:step?", element: <OnboardingShell /> },
  { path: "/gallery/:entry?", element: <GalleryPage /> },
  {
    path: "/device/:kind",
    element: (
      <Suspense fallback={null}>
        <DeviceWindow />
      </Suspense>
    ),
  },
  {
    path: "/float/:runId?",
    element: (
      <Suspense fallback={null}>
        <FloatingChat />
      </Suspense>
    ),
  },
  {
    path: "/chat/:runId",
    element: (
      <Suspense fallback={null}>
        <ChatWindow />
      </Suspense>
    ),
  },
  {
    path: "/",
    element: <ShellRoute />,
    children: [
      { index: true, element: <RootRedirect /> },
      { path: ":pageId/*", element: <PageRoute /> },
    ],
  },
];
