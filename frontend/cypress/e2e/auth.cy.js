/// <reference types="cypress" />

/*
  E2E - Fase 3: Login por roles

  Objetivo:
  Validar que el login funciona correctamente para:
  - administrador,
  - estudiante,
  - bibliotecario,
  - credenciales inválidas.

  Estas pruebas sí usan backend porque login es un flujo real:
  - el formulario envía correo y contraseña,
  - el backend valida credenciales,
  - el frontend guarda sesión en sessionStorage,
  - el usuario es redirigido a su dashboard según rol.
*/

describe("Fase 3 - Login por roles", () => {
  /*
    URL base del backend.

    Tu frontend corre en:
    http://localhost:4321

    Tu backend corre en:
    http://localhost:3000/api
  */
  const API_URL = "http://localhost:3000/api";

  /*
    Usuario administrador creado automáticamente por el backend
    cuando inicia el servidor.
  */
  const adminUser = {
    correo: "admin@biblioteca.com",
    password: "admin123",
  };

  /*
    Creamos correos únicos para evitar errores si ejecutamos Cypress
    varias veces.

    Ejemplo:
    estudiante.e2e.1717777777777@correo.com
  */
  const uniqueId = Date.now();

  const studentUser = {
    nombre: "Estudiante",
    apellido: "E2E",
    correo: `estudiante.e2e.${uniqueId}@correo.com`,
    password: "est123456",
  };

  const librarianUser = {
    nombre: "Bibliotecario",
    apellido: "E2E",
    correo: `bibliotecario.e2e.${uniqueId}@correo.com`,
    password: "biblio123456",
  };

  /*
    Antes de iniciar las pruebas:
    1. Creamos un estudiante con /auth/register.
    2. Creamos otro estudiante temporal.
    3. Entramos como admin desde API.
    4. Buscamos el usuario bibliotecario temporal.
    5. Lo promovemos a bibliotecario con /users/:id/hacer-bibliotecario.

    Esto evita crear manualmente usuarios cada vez.
  */
  before(() => {
    /*
      Creamos usuario estudiante.
      register siempre crea usuarios con rol estudiante.
    */
    cy.request({
      method: "POST",
      url: `${API_URL}/auth/register`,
      body: studentUser,
    }).then((response) => {
      expect(response.status).to.eq(201);
    });

    /*
      Creamos usuario que luego será convertido en bibliotecario.
    */
    cy.request({
      method: "POST",
      url: `${API_URL}/auth/register`,
      body: librarianUser,
    }).then((response) => {
      expect(response.status).to.eq(201);
    });

    /*
      Iniciamos sesión como administrador desde API para obtener token.
    */
    cy.request({
      method: "POST",
      url: `${API_URL}/auth/login`,
      body: adminUser,
    }).then((loginResponse) => {
      expect(loginResponse.status).to.eq(200);

      const token = loginResponse.body.token;

      /*
        Listamos usuarios para encontrar al usuario que vamos a promover
        a bibliotecario.
      */
      cy.request({
        method: "GET",
        url: `${API_URL}/users`,
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }).then((usersResponse) => {
        expect(usersResponse.status).to.eq(200);

        const librarianCandidate = usersResponse.body.find(
          (user) => user.correo === librarianUser.correo,
        );

        expect(librarianCandidate, "usuario bibliotecario creado").to.exist;

        /*
          Convertimos el usuario a bibliotecario.
        */
        cy.request({
          method: "PUT",
          url: `${API_URL}/users/${librarianCandidate.id}/hacer-bibliotecario`,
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
    Antes de cada test limpiamos sessionStorage.

    Esto evita que un login anterior afecte al siguiente test.
  */
  beforeEach(() => {
    cy.visit("/login");

    cy.window().then((window) => {
      window.sessionStorage.clear();
    });
  });

  /*
    Función reutilizable para llenar y enviar el formulario de login.

    Usamos los selectores reales de tu login:
    - #uid
    - #password
    - .login-submit
  */
  function loginFromUi(correo, password) {
    cy.get("#uid").clear().type(correo);
    cy.get("#password").clear().type(password);
    cy.get(".login-submit").click();
  }

  /*
    Valida que la sesión se haya guardado en sessionStorage.
  */
  function expectSessionRole(expectedRole) {
    cy.window().then((window) => {
      const rawSession = window.sessionStorage.getItem("biblioteca_session");

      expect(rawSession, "sesión guardada").to.exist;

      const session = JSON.parse(rawSession);

      expect(session.role).to.eq(expectedRole);
    });
  }

  it("debe iniciar sesión como administrador y redirigir al dashboard admin", () => {
    loginFromUi(adminUser.correo, adminUser.password);

    cy.location("pathname").should("eq", "/admin/dashboard");

    cy.contains("Resumen general").should("be.visible");

    expectSessionRole("administrador");
  });

  it("debe iniciar sesión como estudiante y redirigir al dashboard estudiante", () => {
    loginFromUi(studentUser.correo, studentUser.password);

    cy.location("pathname").should("eq", "/estudiante/dashboard");

    cy.contains("Hola").should("be.visible");

    expectSessionRole("estudiante");
  });

  it("debe iniciar sesión como bibliotecario y redirigir al dashboard bibliotecario", () => {
    loginFromUi(librarianUser.correo, librarianUser.password);

    cy.location("pathname").should("eq", "/bibliotecario/dashboard");

    cy.contains("Préstamos").should("be.visible");

    expectSessionRole("bibliotecario");
  });

  it("debe mostrar error con credenciales inválidas", () => {
    loginFromUi("usuario.incorrecto@correo.com", "wrong123");

    /*
      Debe quedarse en login.
    */
    cy.location("pathname").should("eq", "/login");

    /*
      El login muestra el error en el elemento data-login-error.
    */
    cy.get("[data-login-error]")
      .should("be.visible")
      .and("not.be.empty");

    /*
      No debe guardarse sesión.
    */
    cy.window().then((window) => {
      const rawSession = window.sessionStorage.getItem("biblioteca_session");

      expect(rawSession).to.be.null;
    });
  });
});