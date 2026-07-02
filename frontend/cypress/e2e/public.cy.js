/// <reference types="cypress" />


describe("Fase 2 - Rutas públicas", () => {
 
  it("debe cargar la página principal", () => {
    cy.visit("/");

    cy.location("pathname").should("eq", "/");

    cy.get("body").should("be.visible");
  });

  it("debe cargar el catálogo público", () => {
    cy.visit("/catalogo");

    cy.location("pathname").should("include", "/catalogo");

    cy.get("body").should("be.visible");
  });

 
  it("debe permitir abrir el detalle de un libro desde catálogo", () => {
    cy.visit("/catalogo");

    cy.get('a[href*="/catalogo/"]').first().click();

    cy.location("pathname").should("include", "/catalogo");
  });

  
  it("debe cargar la página de login", () => {
    cy.visit("/login");

    cy.location("pathname").should("include", "/login");

    cy.get("body").should("be.visible");
  });

  it("debe cargar la página de registro", () => {
    cy.visit("/registro");

    cy.location("pathname").should("include", "/registro");

    cy.get("body").should("be.visible");
  });
});