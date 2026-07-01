Backend

npm run dev Levanta el servidor con nodemon

Tests unitarios
npm test              Corre todos los tests unitarios

npm run test:watch    Tests en modo watch (re-ejecuta al guardar)

npm run test:coverage Tests unitarios + reporte de cobertura en coverage/

npm run test:stare    Tests unitarios + s/jest-stare/index.html

Tests de integración

npm run test:integration  Corre los 25 tests de integración (requiere MySQL y biblioteca_test)

Frontend (cd frontend)

npm run dev      Levanta el servidor de Astro en localhost:4321

npm run build    Compila el proyecto para producción en dist/

npm run preview  Previsualiza el build de producción localmente

Tests unitarios

npm test              Corre los tests unitarios de frontend

npm run test:watch    Tests en modo watch

npm run test:coverage Tests unitarios + reporte de cobertura

start coverage/index.html para ejecutar la visualizacion del test en frontend


Tests E2E (Cypress)

npm run cy:open Abre Cypress en modo interactivo
