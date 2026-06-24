/// <reference types="cypress" />

/*
  E2E - Fase 7: Control de acceso por roles

  Objetivo:
  Validar que las rutas protegidas respeten el rol del usuario.

  Ya probamos que cada usuario puede entrar a su propio dashboard.
  Ahora probamos lo contrario:
  que un usuario NO pueda entrar a dashboards que no le corresponden.

  Esto es importante para demostrar seguridad básica en frontend:
  - rutas protegidas,
  - roles correctos,
  - redirección cuando no hay permiso.
*/

describe("Fase 7 - Control de acceso por roles", () => {
  /*
    URL base del backend.
  */
  const API_URL = "http://localhost:3000/api";

  /*
    Usuario admin base del sistema.
  */
  const adminUser = {
    correo: "admin@biblioteca.com",
    password: "admin123",
  };

  /*
    Creamos usuarios únicos para esta ejecución.
    Esto evita problemas si ejecutamos Cypress varias veces.
  */
  const uniqueId = Date.now();

  const studentUser = {
    nombre: "Estudiante",
    apellido: "Acceso",
    correo: `student.access.${uniqueId}@correo.com`,
    password: "student123",
  };

  const librarianUser = {
    nombre: "Bibliotecario",
    apellido: "Acceso",
    correo: `librarian.access.${uniqueId}@correo.com`,
    password: "biblio123",
  };

  /*
    Antes de ejecutar los tests:
    1. Creamos un estudiante.
    2. Creamos otro usuario.
    3. Convertimos el segundo usuario en bibliotecario.
  */
  before(() => {
    /*
      Creamos estudiante.
    */
    cy.request({
      method: "POST",
      url: `${API_URL}/auth/register`,
      body: studentUser,
    }).then((response) => {
      expect(response.status).to.eq(201);
    });

    /*
      Creamos usuario que luego será bibliotecario.
    */
    cy.request({
      method: "POST",
      url: `${API_URL}/auth/register`,
      body: librarianUser,
    }).then((response) => {
      expect(response.status).to.eq(201);
    });

    /*
      Login admin para obtener token.
    */
    cy.request({
      method: "POST",
      url: `${API_URL}/auth/login`,
      body: adminUser,
    }).then((loginResponse) => {
      expect(loginResponse.status).to.eq(200);

      const token = loginResponse.body.token;

      /*
        Buscamos el usuario bibliotecario creado.
      */
      cy.request({
        method: "GET",
        url: `${API_URL}/users`,
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }).then((usersResponse) => {
        expect(usersResponse.status).to.eq(200);

        const createdUser = usersResponse.body.find(
          (user) => user.correo === librarianUser.correo,
        );

        expect(createdUser, "usuario para bibliotecario").to.exist;

        /*
          Lo convertimos en bibliotecario.
        */
        cy.request({
          method: "PUT",
          url: `${API_URL}/users/${createdUser.id}/hacer-bibliotecario`,
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }).then((promoteResponse) => {
          expect(promoteResponse.status).to.eq(200);
        });
      });
    });
  });

  /*
    Limpia sesión antes de cada prueba.
  */
  beforeEach(() => {
    cy.visit("/login", {
      onBeforeLoad(window) {
        window.sessionStorage.clear();
        window.localStorage.clear();
      },
    });
  });

  /*
    Helper para iniciar sesión desde UI.
  */
  function loginFromUi(correo, password) {
    cy.get("#uid").clear().type(correo);
    cy.get("#password").clear().type(password);
    cy.get(".login-submit").click();
  }

  /*
    Helper para validar que una ruta protegida NO quede accesible.

    No exigimos una URL exacta porque RoleGuard puede redirigir a:
    - /login
    - /login?next=...
    - dashboard propio del usuario

    Lo importante para esta prueba es que NO se quede en la ruta prohibida.
  */
  function expectNotAllowedRoute(forbiddenPath) {
    cy.location("pathname", { timeout: 10000 }).should((pathname) => {
      expect(pathname).to.not.eq(forbiddenPath);
    });
  }

  it("debe bloquear dashboards protegidos cuando no hay sesión", () => {
    /*
      Limpiamos sesión antes de visitar rutas protegidas.
    */
    cy.visit("/admin/dashboard", {
      onBeforeLoad(window) {
        window.sessionStorage.clear();
        window.localStorage.clear();
      },
    });

    cy.url().should("include", "/login");

    cy.visit("/bibliotecario/dashboard", {
      onBeforeLoad(window) {
        window.sessionStorage.clear();
        window.localStorage.clear();
      },
    });

    cy.url().should("include", "/login");

    cy.visit("/estudiante/dashboard", {
      onBeforeLoad(window) {
        window.sessionStorage.clear();
        window.localStorage.clear();
      },
    });

    cy.url().should("include", "/login");
  });

  it("debe impedir que estudiante entre al dashboard admin", () => {
    loginFromUi(studentUser.correo, studentUser.password);

    cy.location("pathname").should("eq", "/estudiante/dashboard");

    cy.visit("/admin/dashboard");

    expectNotAllowedRoute("/admin/dashboard");
  });

  it("debe impedir que estudiante entre al dashboard bibliotecario", () => {
    loginFromUi(studentUser.correo, studentUser.password);

    cy.location("pathname").should("eq", "/estudiante/dashboard");

    cy.visit("/bibliotecario/dashboard");

    expectNotAllowedRoute("/bibliotecario/dashboard");
  });

  it("debe impedir que bibliotecario entre al dashboard admin", () => {
    loginFromUi(librarianUser.correo, librarianUser.password);

    cy.location("pathname").should("eq", "/bibliotecario/dashboard");

    cy.visit("/admin/dashboard");

    expectNotAllowedRoute("/admin/dashboard");
  });

  it("debe impedir que bibliotecario entre al dashboard estudiante", () => {
    loginFromUi(librarianUser.correo, librarianUser.password);

    cy.location("pathname").should("eq", "/bibliotecario/dashboard");

    cy.visit("/estudiante/dashboard");

    expectNotAllowedRoute("/estudiante/dashboard");
  });

  it("debe impedir que admin entre al dashboard estudiante", () => {
    loginFromUi(adminUser.correo, adminUser.password);

    cy.location("pathname").should("eq", "/admin/dashboard");

    cy.visit("/estudiante/dashboard");

    expectNotAllowedRoute("/estudiante/dashboard");
  });

  it("debe impedir que admin entre al dashboard bibliotecario", () => {
    loginFromUi(adminUser.correo, adminUser.password);

    cy.location("pathname").should("eq", "/admin/dashboard");

    cy.visit("/bibliotecario/dashboard");

    expectNotAllowedRoute("/bibliotecario/dashboard");
  });
});