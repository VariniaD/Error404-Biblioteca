/// <reference types="cypress" />

/*
  E2E - Fase 6: Flujo administrador

  Objetivo:
  Validar el flujo principal del administrador en navegador real.

  En esta fase no probamos funciones internas.
  Eso ya se probó con Jest en:
  - adminDashboard.test.js
  - adminBooks.test.js
  - adminCategories.test.js

  Aquí probamos comportamiento real:
  - login como administrador,
  - carga del dashboard,
  - navegación entre secciones,
  - búsqueda básica,
  - apertura de modales,
  - cierre de sesión,
  - protección de ruta.
*/

describe("Fase 6 - Flujo administrador", () => {
  /*
    Usuario administrador inicial del sistema.

    Este usuario se crea desde el backend/seed inicial:
    correo: admin@biblioteca.com
    password: admin123
  */
  const adminUser = {
    correo: "admin@biblioteca.com",
    password: "admin123",
  };

  /*
    Antes de cada prueba:
    1. Visitamos login limpiando sesión antes de cargar.
    2. Iniciamos sesión como administrador.
    3. Validamos que llegue al dashboard admin.
  */
  beforeEach(() => {
    cy.visit("/login", {
      onBeforeLoad(window) {
        window.sessionStorage.clear();
        window.localStorage.clear();
      },
    });

    loginAsAdmin();

    cy.location("pathname").should("eq", "/admin/dashboard");
  });

  /*
    Helper para iniciar sesión desde la interfaz.

    Usamos los selectores reales del login:
    - #uid
    - #password
    - .login-submit
  */
  function loginAsAdmin() {
    cy.get("#uid").clear().type(adminUser.correo);
    cy.get("#password").clear().type(adminUser.password);
    cy.get(".login-submit").click();
  }

  /*
    Valida que la sesión del administrador exista en sessionStorage.
  */
  function expectAdminSession() {
    cy.window().then((window) => {
      const rawSession = window.sessionStorage.getItem("biblioteca_session");

      expect(rawSession, "sesión guardada").to.exist;

      const session = JSON.parse(rawSession);

      /*
        En el proyecto se ha manejado admin/administrador.
        Por eso aceptamos cualquiera de los dos valores.
      */
      expect(["admin", "administrador"]).to.include(session.role);
      expect(session.correo).to.eq(adminUser.correo);
      expect(session.dashboard).to.eq("/admin/dashboard");
    });
  }

  it("debe cargar el dashboard del administrador", () => {
    /*
      El dashboard admin inicia en Resumen.
    */
    cy.get("#sec-resumen")
      .should("have.class", "is-active")
      .and("be.visible");

    cy.get("#sec-resumen")
      .contains("Resumen general")
      .should("be.visible");

    /*
      El grid de estadísticas debe existir.
      No exigimos cantidades exactas porque dependen de la base de datos.
    */
    cy.get("#stats-grid").should("exist");

    expectAdminSession();
  });

  it("debe navegar a la sección Libros", () => {
    cy.get('[data-nav="libros"]').click();

    cy.get("#sec-libros")
      .should("have.class", "is-active")
      .and("be.visible");

    cy.get("#sec-libros")
      .contains("Gestión de Libros")
      .should("be.visible");

    cy.get("#tbody-libros").should("exist");
  });

  it("debe permitir buscar libros", () => {
    cy.get('[data-nav="libros"]').click();

    /*
      Validamos que el buscador exista y permita escribir.

      No exigimos resultados porque eso depende de los datos cargados.
    */
    cy.get('[data-search="libros"]')
      .should("be.visible")
      .clear()
      .type("clean")
      .should("have.value", "clean");

    cy.get('[data-search="libros"]').clear();
  });

  it("debe abrir el modal de Nuevo Libro", () => {
    cy.get('[data-nav="libros"]').click();

    cy.get("#btn-nuevo-libro").click();

    /*
      Validamos que el modal se abra.
    */
    cy.get("#modal-overlay").should("have.class", "is-open");

    cy.get("#modal-title")
      .should("be.visible")
      .and("contain", "Nuevo Libro");

    /*
      Validamos que el formulario de libro exista.
      No enviamos el formulario porque esta fase solo valida apertura del flujo.
    */
    cy.get("#form-libro").should("exist");

    /*
      Cerramos el modal usando el botón X.
    */
    cy.get("#modal-close").click();

    cy.get("#modal-overlay").should("not.have.class", "is-open");
  });

  it("debe navegar a la sección Categorías", () => {
    cy.get('[data-nav="categorias"]').click();

    cy.get("#sec-categorias")
      .should("have.class", "is-active")
      .and("be.visible");

    cy.get("#sec-categorias")
      .contains("Categorías")
      .should("be.visible");

    cy.get("#tbody-categorias").should("exist");
  });

  it("debe permitir buscar categorías", () => {
    cy.get('[data-nav="categorias"]').click();

    /*
      Validamos que el buscador de categorías exista y permita escribir.
    */
    cy.get('[data-search="categorias"]')
      .should("be.visible")
      .clear()
      .type("programacion")
      .should("have.value", "programacion");

    cy.get('[data-search="categorias"]').clear();
  });

  it("debe abrir el modal de Nueva Categoría", () => {
    cy.get('[data-nav="categorias"]').click();

    cy.get("#btn-nueva-categoria").click();

    cy.get("#modal-overlay").should("have.class", "is-open");

    cy.get("#modal-title")
      .should("be.visible")
      .and("contain", "Nueva Categoría");

    cy.get("#form-categoria").should("exist");

    cy.get("#modal-close").click();

    cy.get("#modal-overlay").should("not.have.class", "is-open");
  });

  it("debe navegar a la sección Usuarios", () => {
    cy.get('[data-nav="usuarios"]').click();

    cy.get("#sec-usuarios")
      .should("have.class", "is-active")
      .and("be.visible");

    cy.get("#sec-usuarios")
      .contains("Gestión de Usuarios")
      .should("be.visible");

    cy.get("#tbody-usuarios").should("exist");
  });

  it("debe navegar a la sección Préstamos", () => {
    cy.get('[data-nav="prestamos"]').click();

    cy.get("#sec-prestamos")
      .should("have.class", "is-active")
      .and("be.visible");

    cy.get("#sec-prestamos")
      .contains("Préstamos del sistema")
      .should("be.visible");

    cy.get("#tbody-prestamos").should("exist");
  });

  it("debe navegar a la sección Reservas", () => {
    cy.get('[data-nav="reservas"]').click();

    cy.get("#sec-reservas")
      .should("have.class", "is-active")
      .and("be.visible");

    cy.get("#sec-reservas")
      .contains("Reservas del sistema")
      .should("be.visible");

    cy.get("#tbody-reservas").should("exist");
  });

  it("debe navegar a la sección Reportes", () => {
    cy.get('[data-nav="reportes"]').click();

    cy.get("#sec-reportes")
      .should("have.class", "is-active")
      .and("be.visible");

    cy.get("#sec-reportes")
      .contains("Reportes")
      .should("be.visible");

    cy.get("#stats-reportes").should("exist");
  });

  it("debe navegar a la sección Auditoría", () => {
    cy.get('[data-nav="auditoria"]').click();

    cy.get("#sec-auditoria")
      .should("have.class", "is-active")
      .and("be.visible");

    cy.get("#sec-auditoria")
      .contains("Auditoría")
      .should("be.visible");

    cy.get("#tbody-auditoria").should("exist");
  });

  it("debe cerrar sesión correctamente", () => {
    cy.get("[data-logout-button]").click();

    cy.location("pathname").should("eq", "/login");

    cy.window().then((window) => {
      const rawSession = window.sessionStorage.getItem("biblioteca_session");

      expect(rawSession).to.be.null;
    });
  });
});

/*
  E2E - Protección de rutas del administrador

  Este bloque está separado porque NO debe usar el beforeEach
  del flujo administrador.

  En el flujo principal, beforeEach siempre inicia sesión.
  Aquí queremos probar acceso sin sesión.
*/
describe("Fase 6 - Protección de rutas del administrador", () => {
  it("debe redirigir a login si intenta entrar al dashboard sin sesión", () => {
    /*
      Primero visitamos una ruta pública y limpiamos sesión.
    */
    cy.visit("/login", {
      onBeforeLoad(window) {
        window.sessionStorage.clear();
        window.localStorage.clear();
      },
    });

    /*
      Confirmamos que no exista sesión.
    */
    cy.window().then((window) => {
      expect(window.sessionStorage.getItem("biblioteca_session")).to.be.null;
    });

    /*
      Intentamos entrar directamente al dashboard protegido.
    */
    cy.visit("/admin/dashboard", {
      onBeforeLoad(window) {
        window.sessionStorage.clear();
        window.localStorage.clear();
      },
    });

    /*
      RoleGuard puede redirigir a:
      /login
      o
      /login?next=%2F...
    */
    cy.url().should("include", "/login");
  });
});