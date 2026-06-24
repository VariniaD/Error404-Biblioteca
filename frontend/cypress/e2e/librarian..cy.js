/// <reference types="cypress" />

/*
  E2E - Fase 5: Flujo bibliotecario

  Objetivo:
  Validar el flujo principal del bibliotecario en navegador real.

  En esta fase no probamos funciones internas.
  Eso ya se probó con Jest en:
  - librarianLoans.test.js
  - librarianReservations.test.js
  - librarianCreateLoan.test.js

  Aquí probamos comportamiento real:
  - login como bibliotecario,
  - carga del dashboard,
  - navegación entre Préstamos y Reservas,
  - filtros de préstamos,
  - filtros de reservas,
  - apertura del modal Nuevo Préstamo,
  - carga básica del formulario,
  - cierre de sesión,
  - protección de ruta.
*/

describe("Fase 5 - Flujo bibliotecario", () => {
  /*
    URL base del backend.

    Frontend:
    http://localhost:4321

    Backend:
    http://localhost:3000/api
  */
  const API_URL = "http://localhost:3000/api";

  /*
    Usuario administrador base del sistema.

    Lo usamos desde API para promover un usuario estudiante
    a bibliotecario.
  */
  const adminUser = {
    correo: "admin@biblioteca.com",
    password: "admin123",
  };

  /*
    Creamos un usuario único para esta ejecución.

    Primero se registra como estudiante.
    Luego lo convertimos en bibliotecario usando el endpoint del admin.
  */
  const uniqueId = Date.now();

  const librarianUser = {
    nombre: "Bibliotecario",
    apellido: "E2E",
    correo: `librarian.flow.${uniqueId}@correo.com`,
    password: "biblio123",
  };

  /*
    Antes de todas las pruebas:
    1. Registramos un usuario nuevo.
    2. Iniciamos sesión como admin desde API.
    3. Buscamos el usuario creado.
    4. Lo promovemos a bibliotecario.
  */
  before(() => {
    /*
      Registramos el usuario.
      El backend lo crea inicialmente como estudiante.
    */
    cy.request({
      method: "POST",
      url: `${API_URL}/auth/register`,
      body: librarianUser,
    }).then((response) => {
      expect(response.status).to.eq(201);
    });

    /*
      Iniciamos sesión como administrador para obtener token.
    */
    cy.request({
      method: "POST",
      url: `${API_URL}/auth/login`,
      body: adminUser,
    }).then((loginResponse) => {
      expect(loginResponse.status).to.eq(200);

      const token = loginResponse.body.token;

      /*
        Listamos usuarios para encontrar al usuario recién creado.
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

        expect(createdUser, "usuario creado para bibliotecario").to.exist;

        /*
          Promovemos el usuario a bibliotecario.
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
    Antes de cada prueba:
    1. Visitamos login limpiando sesión antes de cargar.
    2. Iniciamos sesión como bibliotecario.
    3. Validamos que llegue al dashboard correspondiente.
  */
  beforeEach(() => {
    cy.visit("/login", {
      onBeforeLoad(window) {
        window.sessionStorage.clear();
        window.localStorage.clear();
      },
    });

    loginAsLibrarian();

    cy.location("pathname").should("eq", "/bibliotecario/dashboard");
  });

  /*
    Helper para iniciar sesión desde la interfaz.

    Usamos los selectores reales del login:
    - #uid
    - #password
    - .login-submit
  */
  function loginAsLibrarian() {
    cy.get("#uid").clear().type(librarianUser.correo);
    cy.get("#password").clear().type(librarianUser.password);
    cy.get(".login-submit").click();
  }

  /*
    Valida que la sesión del bibliotecario exista en sessionStorage.
  */
  function expectLibrarianSession() {
    cy.window().then((window) => {
      const rawSession = window.sessionStorage.getItem("biblioteca_session");

      expect(rawSession, "sesión guardada").to.exist;

      const session = JSON.parse(rawSession);

      expect(session.role).to.eq("bibliotecario");
      expect(session.correo).to.eq(librarianUser.correo);
      expect(session.dashboard).to.eq("/bibliotecario/dashboard");
    });
  }

  it("debe cargar el dashboard del bibliotecario", () => {
    /*
      El dashboard del bibliotecario inicia en la sección Préstamos.
    */
    cy.get("#sec-prestamos")
      .should("have.class", "is-active")
      .and("be.visible");

    cy.get("#tbody-prestamos").should("exist");
    cy.get("#stats-prestamos").should("exist");

    cy.contains("Gestión de préstamos").should("be.visible");

    expectLibrarianSession();
  });

  it("debe mostrar la sección de préstamos", () => {
    /*
      Hacemos click en el menú Préstamos.
      Aunque ya sea la sección inicial, validamos que el botón funcione.
    */
    cy.get('[data-nav="prestamos"]').click();

    cy.get("#sec-prestamos")
      .should("have.class", "is-active")
      .and("be.visible");

    cy.contains("Préstamos del sistema").should("be.visible");
    cy.get("#tbody-prestamos").should("exist");
  });

  it("debe filtrar préstamos por estado", () => {
    cy.get('[data-nav="prestamos"]').click();

    /*
      Cambiamos el filtro a activos.

      No exigimos que existan préstamos activos, porque la base puede variar.
      Solo validamos que el control exista y acepte el cambio.
    */
    cy.get("#filtro-estado-prestamo")
      .should("be.visible")
      .select("activo")
      .should("have.value", "activo");

    /*
      Luego volvemos a todos.
    */
    cy.get("#filtro-estado-prestamo")
      .select("todos")
      .should("have.value", "todos");
  });

  it("debe permitir buscar préstamos", () => {
    cy.get('[data-nav="prestamos"]').click();

    /*
      Validamos que el buscador exista y permita escribir.

      No obligamos a que encuentre resultados porque depende
      de los datos cargados en la base.
    */
    cy.get('[data-search="prestamos"]')
      .should("be.visible")
      .clear()
      .type("ana")
      .should("have.value", "ana");

    cy.get('[data-search="prestamos"]').clear();
  });

  it("debe abrir el modal de Nuevo Préstamo", () => {
    cy.get('[data-nav="prestamos"]').click();

    cy.get("#btn-nuevo-prestamo").click();

    /*
      Validamos que el modal se abra y muestre el formulario.
    */
    cy.get("#modal-overlay").should("have.class", "is-open");

    cy.get("#modal-title")
      .should("be.visible")
      .and("contain", "Nuevo Préstamo");

    cy.get("#form-prestamo").should("exist");

    /*
      Validamos campos principales del formulario.
    */
    cy.get('select[name="usuario_id"]').should("exist");
    cy.get("#sel-libro-prestamo").should("exist");
    cy.get("#sel-ejemplar-prestamo").should("exist");
    cy.get('input[name="fecha_inicio"]').should("exist");
    cy.get('input[name="fecha_vencimiento"]').should("exist");
    cy.get('textarea[name="observaciones"]').should("exist");

    /*
      Cerramos el modal.
    */
    cy.get("#btn-cancelar-prestamo").click();

    cy.get("#modal-overlay").should("not.have.class", "is-open");
  });

  it("debe navegar a la sección Reservas", () => {
    cy.get('[data-nav="reservas"]').click();

    cy.get("#sec-reservas")
      .should("have.class", "is-active")
      .and("be.visible");

    cy.contains("Reservas del sistema").should("be.visible");
    cy.get("#tbody-reservas").should("exist");
  });

  it("debe filtrar reservas por estado", () => {
    cy.get('[data-nav="reservas"]').click();

    /*
      Cambiamos el filtro de reservas.

      Igual que con préstamos, no dependemos de que existan datos.
      Solo validamos que el control funcione.
    */
    cy.get("#filtro-estado-reserva")
      .should("be.visible")
      .select("pendiente")
      .should("have.value", "pendiente");

    cy.get("#filtro-estado-reserva")
      .select("todos")
      .should("have.value", "todos");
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
  E2E - Protección de rutas del bibliotecario

  Este bloque está separado porque NO debe usar el beforeEach
  del flujo bibliotecario.

  En el flujo principal, beforeEach siempre inicia sesión.
  Aquí queremos probar acceso sin sesión.
*/
describe("Fase 5 - Protección de rutas del bibliotecario", () => {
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
    cy.visit("/bibliotecario/dashboard", {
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