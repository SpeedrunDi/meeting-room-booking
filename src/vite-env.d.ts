interface ImportMetaEnv {
  /** Базовый адрес API, по умолчанию тот же origin. */
  readonly VITE_API_URL?: string;
  /** 'true' — запросы обслуживает MSW в браузере. */
  readonly VITE_ENABLE_MOCKS?: string;
}
