export function StartupError() {
  return (
    <main role="alert">
      <h1>Не удалось запустить демо-сервер</h1>
      <p>
        Приложение использует Service Worker вместо настоящего API. Проверьте, что он разрешён в
        браузере, и перезагрузите страницу.
      </p>
    </main>
  );
}
