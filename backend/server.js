import { createLeadServer, integrationMode, loadDotEnv } from './http.js';

loadDotEnv();

const server = createLeadServer();
const { port, host } = server.context;

/**
 * Прод-процесс приёма заявок.
 * Dev-сервер Vite подключает тот же обработчик сам, этот файл для `node backend/server.js`.
 */
server.listen(port, host, () => {
  console.log(`[lead] http://${host}:${port} mode=${integrationMode(server.context)}`);
});
