export function Loading() {
  return <p className="state">Carregando…</p>;
}

export function ErrorMessage({ message }: { message: string }) {
  return <p className="state state-error">{message}</p>;
}
