import { lazy, Suspense } from "react";
import NotebookReader from "./NotebookReader";

const Preview = import.meta.env.DEV ? lazy(() => import("./NotebookPreview")) : NotebookReader;

export default function NotebookDemo() {
  return <Suspense><Preview/></Suspense>;
}
