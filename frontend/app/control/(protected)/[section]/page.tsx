import { notFound } from "next/navigation";
import { ControlWorkspace } from "../../../../components/control/workspace";
export default async function ControlPage({params}: {params:Promise<{section:string}>}) {
  const {section}=await params;
  if (!["matches","results","teams","players","news","settings"].includes(section)) notFound();
  return <ControlWorkspace section={section}/>;
}
