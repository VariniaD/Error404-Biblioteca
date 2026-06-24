/// <reference types="cypress" />

/*
  E2E - Fase 4: Flujo estudiante

  Objetivo:
  Validar el flujo principal del estudiante en navegador real.

  En esta fase no probamos funciones internas.
  Eso ya lo hicimos con Jest.

  Aquí probamos comportamiento real:
  - login,
  - dashboard,
  - navegación interna,
  - búsqueda,
  - logout,
  - protección de ruta.
*/

describe("Fase 4 - Flujo estudiante", () => {
    /*
      URL base del backend.
  
      Frontend:
      http://localhost:4321
  
      Backend:
      http://localhost:3000/api
    */
    const API_URL = "http://localhost:3000/api";

    /*
      Creamos un usuario estudiante único para esta ejecución.
  
      Date.now() evita chocar con usuarios creados en pruebas anteriores.
    */
    const uniqueId = Date.now();

    const studentUser = {
        nombre: "Estudiante",
        apellido: "E2E",
        correo: `student.flow.${uniqueId}@correo.com`,
        password: "student123",
    };

    /*
      Antes de ejecutar las pruebas, registramos un estudiante real
      usando el backend.
  
      El endpoint /auth/register crea usuarios con rol estudiante.
    */
    before(() => {
        cy.request({
            method: "POST",
            url: `${API_URL}/auth/register`,
            body: studentUser,
        }).then((response) => {
            expect(response.status).to.eq(201);
        });
    });

    beforeEach(() => {
        /*
          Limpiamos sessionStorage antes de que cargue /login.
      
          Esto es importante porque login.astro redirige automáticamente
          si detecta una sesión activa.
      
          Si limpiamos después de cy.visit("/login"), puede ser tarde:
          la página ya pudo habernos mandado al dashboard.
        */
        cy.visit("/login", {
            onBeforeLoad(window) {
                window.sessionStorage.clear();
            },
        });

        loginAsStudent();

        cy.location("pathname").should("eq", "/estudiante/dashboard");
    });
    /*
      Helper para iniciar sesión desde la interfaz.
  
      Usamos los selectores reales del formulario:
      - #uid
      - #password
      - .login-submit
    */
    function loginAsStudent() {
        cy.get("#uid").clear().type(studentUser.correo);
        cy.get("#password").clear().type(studentUser.password);
        cy.get(".login-submit").click();
    }

    /*
      Valida que la sesión del estudiante exista en sessionStorage.
    */
    function expectStudentSession() {
        cy.window().then((window) => {
            const rawSession = window.sessionStorage.getItem("biblioteca_session");

            expect(rawSession, "sesión guardada").to.exist;

            const session = JSON.parse(rawSession);

            expect(session.role).to.eq("estudiante");
            expect(session.correo).to.eq(studentUser.correo);
            expect(session.dashboard).to.eq("/estudiante/dashboard");
        });
    }

    it("debe cargar el dashboard del estudiante", () => {
        /*
          Validamos que el dashboard cargue correctamente.
        */
        cy.contains("Hola").should("be.visible");
        cy.contains("Mis Préstamos Activos").should("be.visible");
        cy.contains("Mis Reservas").should("be.visible");

        /*
          Validamos que exista sesión activa.
        */
        expectStudentSession();
    });

    it("debe navegar a la sección Mis Préstamos", () => {
        /*
          El botón usa data-nav-btn="prestamos".
          Puede existir más de uno, por eso usamos first().
        */
        cy.get('[data-nav-btn="prestamos"]').first().click();

        cy.get("#page-prestamos")
            .should("have.class", "is-active")
            .and("be.visible");

        cy.contains("Todos mis Préstamos").should("be.visible");
        cy.get("#tbody-mis-prestamos").should("be.visible");
    });
    it("debe navegar a la sección Reservas", () => {
        cy.get('[data-nav-btn="reservas"]').first().click();

        /*
          Validamos que la sección de reservas sea la activa.
    
          No usamos cy.contains("Mis Reservas") de forma global
          porque ese texto también puede existir en otras secciones ocultas.
        */
        cy.get("#page-reservas")
            .should("have.class", "is-active")
            .and("be.visible");

        /*
          Buscamos el texto solo dentro de #page-reservas.
          Así evitamos que Cypress encuentre un título oculto en otra sección.
        */
        cy.get("#page-reservas")
            .contains("Mis Reservas")
            .should("be.visible");

        cy.get("#tbody-mis-reservas").should("be.visible");
    });

    it("debe navegar a la sección Historial", () => {
        cy.get('[data-nav-btn="historial"]').first().click();

        cy.get("#page-historial")
            .should("have.class", "is-active")
            .and("be.visible");

        cy.contains("Historial de Préstamos").should("be.visible");
        cy.get("#tbody-historial").should("be.visible");
    });

    it("debe navegar a la sección Notificaciones", () => {
        cy.get('[data-nav-btn="notificaciones"]').click();

        cy.get("#page-notificaciones")
            .should("have.class", "is-active")
            .and("be.visible");

        cy.contains("Notificaciones").should("be.visible");
        cy.get("#notif-list").should("be.visible");
    });

    it("debe permitir buscar desde el dashboard y redirigir al catálogo", () => {
        /*
          En el dashboard existe un formulario de búsqueda
          que envía al catálogo usando método GET.
        */
        cy.get(".student-search-form input[name='q']")
            .clear()
            .type("clean code");

        cy.get(".student-search-form").submit();

        cy.location("pathname").should("eq", "/catalogo");

        /*
          Validamos que la búsqueda haya viajado como query param.
          No exigimos el texto exacto completo por si el navegador usa + o %20.
        */
        cy.location("search").should("include", "q=");
    });

    it("debe permitir ir al catálogo desde el dashboard", () => {
        cy.get('a[href="/catalogo"]').first().click();

        cy.location("pathname").should("eq", "/catalogo");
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
  E2E - Protección de rutas del estudiante

  Este bloque está separado porque NO debe usar el beforeEach
  del flujo estudiante.

  En el flujo principal, beforeEach siempre inicia sesión.
  Aquí queremos probar exactamente lo contrario:
  entrar sin sesión.
*/
/*
  E2E - Protección de rutas del estudiante

  Este bloque está separado porque NO debe usar el beforeEach
  del flujo estudiante.

  En el flujo principal, beforeEach siempre inicia sesión.
  Aquí queremos probar exactamente lo contrario:
  entrar sin sesión.
*/
describe("Fase 4 - Protección de rutas del estudiante", () => {
    it("debe redirigir a login si intenta entrar al dashboard sin sesión", () => {
        /*
          Primero visitamos una página pública limpiando cualquier sesión
          antes de que cargue la aplicación.
    
          Usamos /login porque es una ruta pública.
        */
        cy.visit("/login", {
            onBeforeLoad(window) {
                window.sessionStorage.clear();
                window.localStorage.clear();
            },
        });

        /*
          Confirmamos que no quedó sesión guardada.
        */
        cy.window().then((window) => {
            expect(window.sessionStorage.getItem("biblioteca_session")).to.be.null;
        });

        /*
          Ahora intentamos entrar directamente al dashboard protegido.
        */
        cy.visit("/estudiante/dashboard", {
            onBeforeLoad(window) {
                window.sessionStorage.clear();
                window.localStorage.clear();
            },
        });

        /*
          RoleGuard puede redirigir a:
          /login
          o
          /login?next=%2Festudiante%2Fdashboard
    
          Por eso usamos include y no eq.
        */
        cy.url().should("include", "/login");
    });
});