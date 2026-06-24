export default {
  // Usamos jsdom porque auth.js trabaja con sessionStorage,
  // y sessionStorage existe en el navegador, no en Node puro.
  testEnvironment: "jsdom",

  // Define una URL base para evitar errores de sessionStorage en jsdom.
  testEnvironmentOptions: {
    url: "http://localhost:4321/",
  },

  // Indicamos dónde estarán nuestros unit tests.
  testMatch: ["<rootDir>/test/unit/**/*.test.js"],

  // Limpia automáticamente los mocks entre pruebas.
  clearMocks: true,
  
  collectCoverage: true,

  // Archivos que queremos medir en cobertura.
  collectCoverageFrom: [
    "src/lib/**/*.js",
    "!src/lib/**/*.test.js",
  ],

  // Carpeta donde se guardará el reporte de cobertura.
  coverageDirectory: "coverage",

    coverageReporters: ["text", "text-summary", "html", "lcov"],
};