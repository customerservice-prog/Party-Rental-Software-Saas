// Shown to the public while a tenant's website is not yet published and the
// platform requires publishing first (see lib/storefrontVisibility.ts).
export default function StorefrontUnpublished({ name }: { name: string }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6">
      <div className="max-w-md rounded-2xl border bg-white p-8 text-center shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">{name}</h1>
        <p className="mt-3 text-slate-600">Our online rental website is coming soon. Please check back shortly.</p>
      </div>
    </main>
  );
}
