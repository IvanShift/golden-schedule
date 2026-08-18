export function PublicScheduleView({ token }: { token: string | null }) {
  return (
    <main>
      <p>{token ? 'Загрузка расписания…' : 'Ссылка больше не действует'}</p>
    </main>
  );
}
