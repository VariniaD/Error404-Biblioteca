/// <reference types="cypress" />


describe("Fase 3 - Login por roles", () => {
  
  const API_URL = "http://localhost:3000/api";

  const adminUser = {
    correo: "admin@biblioteca.com",
    password: "admin123",
  };

  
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

  before(() => {
    
    cy.request({
      method: "POST",
      url: `${API_URL}/auth/register`,
      body: studentUser,
    }).then((response) => {
      expect(response.status).to.eq(201);
    });

    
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

        const librarianCandidate = usersResponse.body.find(
          (user) => user.correo === librarianUser.correo,
        );

        expect(librarianCandidate, "usuario bibliotecario creado").to.exist;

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

 
  beforeEach(() => {
    cy.visit("/login");

    cy.window().then((window) => {
      window.sessionStorage.clear();
    });
  });

  
  function loginFromUi(correo, password) {
    cy.get("#uid").clear().type(correo);
    cy.get("#password").clear().type(password);
    cy.get(".login-submit").click();
  }

  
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

    
    cy.location("pathname").should("eq", "/login");

    
    cy.get("[data-login-error]")
      .should("be.visible")
      .and("not.be.empty");

    cy.window().then((window) => {
      const rawSession = window.sessionStorage.getItem("biblioteca_session");

      expect(rawSession).to.be.null;
    });
  });
});