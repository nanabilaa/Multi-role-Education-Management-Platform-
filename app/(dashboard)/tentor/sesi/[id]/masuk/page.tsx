import { redirect } from 'next/navigation'

export default function MasukSesiRedirectPage({
  params,
}: {
  params: { id: string }
}) {
  redirect(`/tentor/sesi/${params.id}/jurnal`)
}
