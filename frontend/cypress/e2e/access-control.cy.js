/// <reference types="cypress" />


describe("Fase 7 - Control de acceso por roles", () => {

  const API_URL = "http://localhost:3000/api";


  const adminUser = {
    correo: "admin@biblioteca.com",
    password: "admin123",
  };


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

        const createdUser = usersResponse.body.find(
          (user) => user.correo === librarianUser.correo,
        );

        expect(createdUser, "usuario para bibliotecario").to.exist;

        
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
  });

  
  function loginFromUi(correo, password) {
    cy.get("#uid").clear().type(correo);
    cy.get("#password").clear().type(password);
    cy.get(".login-submit").click();
  }

 
  function expectNotAllowedRoute(forbiddenPath) {
    cy.location("pathname", { timeout: 10000 }).should((pathname) => {
      expect(pathname).to.not.eq(forbiddenPath);
    });
  }

  it("debe bloquear dashboards protegidos cuando no hay sesión", () => {
   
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