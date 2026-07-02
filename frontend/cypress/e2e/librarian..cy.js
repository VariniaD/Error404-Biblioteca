/// <reference types="cypress" />



describe("Fase 5 - Flujo bibliotecario", () => {
  
  const API_URL = "http://localhost:3000/api";

 
  const adminUser = {
    correo: "admin@biblioteca.com",
    password: "admin123",
  };

  
  const uniqueId = Date.now();

  const librarianUser = {
    nombre: "Bibliotecario",
    apellido: "E2E",
    correo: `librarian.flow.${uniqueId}@correo.com`,
    password: "biblio123",
  };

 
  before(() => {
    
    cy.request({
      method: "POST",
      url: `${API_URL}/auth/register`,
      body: librarianUser,
    }).then((response) => {
      expect(response.status).to.eq(201);
    });

  
    cy.request({
      method: "POST",
      url: `${API_URL}/auth/login`,
      body: adminUser,
    }).then((loginResponse) => {
      expect(loginResponse.status).to.eq(200);

      const token = loginResponse.body.token;

      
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

  
  function loginAsLibrarian() {
    cy.get("#uid").clear().type(librarianUser.correo);
    cy.get("#password").clear().type(librarianUser.password);
    cy.get(".login-submit").click();
  }

  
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
    
    cy.get("#sec-prestamos")
      .should("have.class", "is-active")
      .and("be.visible");

    cy.get("#tbody-prestamos").should("exist");
    cy.get("#stats-prestamos").should("exist");

    cy.contains("Gestión de préstamos").should("be.visible");

    expectLibrarianSession();
  });

  it("debe mostrar la sección de préstamos", () => {
    
    cy.get('[data-nav="prestamos"]').click();

    cy.get("#sec-prestamos")
      .should("have.class", "is-active")
      .and("be.visible");

    cy.contains("Préstamos del sistema").should("be.visible");
    cy.get("#tbody-prestamos").should("exist");
  });

  it("debe filtrar préstamos por estado", () => {
    cy.get('[data-nav="prestamos"]').click();

    
    cy.get("#filtro-estado-prestamo")
      .should("be.visible")
      .select("activo")
      .should("have.value", "activo");

    cy.get("#filtro-estado-prestamo")
      .select("todos")
      .should("have.value", "todos");
  });

  it("debe permitir buscar préstamos", () => {
    cy.get('[data-nav="prestamos"]').click();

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

    
    cy.get("#modal-overlay").should("have.class", "is-open");

    cy.get("#modal-title")
      .should("be.visible")
      .and("contain", "Nuevo Préstamo");

    cy.get("#form-prestamo").should("exist");

    
    cy.get('select[name="usuario_id"]').should("exist");
    cy.get("#sel-libro-prestamo").should("exist");
    cy.get("#sel-ejemplar-prestamo").should("exist");
    cy.get('input[name="fecha_inicio"]').should("exist");
    cy.get('input[name="fecha_vencimiento"]').should("exist");
    cy.get('textarea[name="observaciones"]').should("exist");

    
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

describe("Fase 5 - Protección de rutas del bibliotecario", () => {
  it("debe redirigir a login si intenta entrar al dashboard sin sesión", () => {
    cy.visit("/login", {
      onBeforeLoad(window) {
        window.sessionStorage.clear();
        window.localStorage.clear();
      },
    });

    
    cy.window().then((window) => {
      expect(window.sessionStorage.getItem("biblioteca_session")).to.be.null;
    });

    cy.visit("/bibliotecario/dashboard", {
      onBeforeLoad(window) {
        window.sessionStorage.clear();
        window.localStorage.clear();
      },
    });

    cy.url().should("include", "/login");
  });
});