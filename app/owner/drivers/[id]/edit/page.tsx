import { redirect } from "next/navigation";

export default async function EditDriverRedirect(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  redirect(`/owner/drivers/${id}`);
}
