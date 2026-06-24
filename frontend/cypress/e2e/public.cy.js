/// <reference types="cypress" />

/*
  E2E - Fase 2: Smoke tests públicos

  Objetivo:
  Validar que las páginas públicas principales cargan correctamente.

  Estas pruebas no necesitan login porque verifican rutas abiertas:
  - inicio,
  - catálogo,
  - detalle de libro,
  - login,
  - registro.

  Son pruebas "smoke", es decir, pruebas rápidas para confirmar
  que la aplicación abre y no está rota de forma general.
*/

describe("Fase 2 - Rutas públicas", () => {
  /*
    La página principal debe cargar sin iniciar sesión.

    Aquí no dependemos de un texto demasiado específico.
    Solo verificamos que la ruta cargue correctamente.
  */
  it("debe cargar la página principal", () => {
    cy.visit("/");

    cy.location("pathname").should("eq", "/");

    /*
      Validamos que exista contenido visible en el body.
      Esto confirma que Astro renderizó la página.
    */
    cy.get("body").should("be.visible");
  });

  /*
    El catálogo debe ser público.
    Esto es importante porque una decisión del proyecto fue que
    el visitante pueda ver libros sin iniciar sesión.
  */
  it("debe cargar el catálogo público", () => {
    cy.visit("/catalogo");

    cy.location("pathname").should("include", "/catalogo");

    cy.get("body").should("be.visible");
  });

  /*
    Desde el catálogo debería existir al menos un enlace al detalle.

    Esta prueba busca enlaces que contengan "/catalogo/".
    Si tu ruta de detalle usa otra forma, por ejemplo:
    /catalogo/detalle?id=1
    también debería funcionar.
  */
  it("debe permitir abrir el detalle de un libro desde catálogo", () => {
    cy.visit("/catalogo");

    /*
      Esperamos que exista al menos un enlace hacia detalle.
      Si falla aquí, puede ser porque:
      - el backend no está levantado,
      - no hay libros cargados,
      - el enlace de detalle usa otra ruta.
    */
    cy.get('a[href*="/catalogo/"]').first().click();

    cy.location("pathname").should("include", "/catalogo");
  });

  /*
    La pantalla de login debe cargar correctamente.
  */
  it("debe cargar la página de login", () => {
    cy.visit("/login");

    cy.location("pathname").should("include", "/login");

    cy.get("body").should("be.visible");
  });

  /*
    La pantalla de registro debe cargar correctamente.
  */
  it("debe cargar la página de registro", () => {
    cy.visit("/registro");

    cy.location("pathname").should("include", "/registro");

    cy.get("body").should("be.visible");
  });
});