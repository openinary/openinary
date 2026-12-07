import { redirect } from "next/navigation";

/** The uploader moved into the dashboard (Build, Uploader). */
export default function UploaderDemoPage() {
  redirect("/get-started/uploader");
}
