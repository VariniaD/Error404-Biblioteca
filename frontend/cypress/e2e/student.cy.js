/// <reference types="cypress" />


describe("Fase 4 - Flujo estudiante", () => {
    const API_URL = "http://localhost:3000/api";

    const uniqueId = Date.now();

    const studentUser = {
        nombre: "Estudiante",
        apellido: "E2E",
        correo: `student.flow.${uniqueId}@correo.com`,
        password: "student123",
    };

    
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
    
        cy.visit("/login", {
            onBeforeLoad(window) {
                window.sessionStorage.clear();
            },
        });

        loginAsStudent();

        cy.location("pathname").should("eq", "/estudiante/dashboard");
    });
    
    function loginAsStudent() {
        cy.get("#uid").clear().type(studentUser.correo);
        cy.get("#password").clear().type(studentUser.password);
        cy.get(".login-submit").click();
    }

    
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
        
        cy.contains("Hola").should("be.visible");
        cy.contains("Mis Préstamos Activos").should("be.visible");
        cy.contains("Mis Reservas").should("be.visible");

        expectStudentSession();
    });

    it("debe navegar a la sección Mis Préstamos", () => {
       
        cy.get('[data-nav-btn="prestamos"]').first().click();

        cy.get("#page-prestamos")
            .should("have.class", "is-active")
            .and("be.visible");

        cy.contains("Todos mis Préstamos").should("be.visible");
        cy.get("#tbody-mis-prestamos").should("be.visible");
    });
    it("debe navegar a la sección Reservas", () => {
        cy.get('[data-nav-btn="reservas"]').first().click();

        
        cy.get("#page-reservas")
            .should("have.class", "is-active")
            .and("be.visible");

        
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
        
        cy.get(".student-search-form input[name='q']")
            .clear()
            .type("clean code");

        cy.get(".student-search-form").submit();

        cy.location("pathname").should("eq", "/catalogo");

        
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

describe("Fase 4 - Protección de rutas del estudiante", () => {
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

        
        cy.visit("/estudiante/dashboard", {
            onBeforeLoad(window) {
                window.sessionStorage.clear();
                window.localStorage.clear();
            },
        });

        cy.url().should("include", "/login");
    });
});