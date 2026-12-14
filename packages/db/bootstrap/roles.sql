-- Roles y base de datos de STO Manager (docs/PLANIFICACION.md §8.1).
--
-- Se ejecuta UNA sola vez, como superusuario, con psql y variables:
--   psql -v ON_ERROR_STOP=1 \
--        -v db_name=sto_manager -v owner_password=... -v app_password=... \
--        -f packages/db/bootstrap/roles.sql
--
-- Las contraseñas llegan como variables de psql y se citan con :'var' (nunca se concatenan).
-- En local lo ejecuta Docker Compose; en producción, el procedimiento de F7.

\set ON_ERROR_STOP on

-- Dueño del esquema: solo lo usan las migraciones, nunca la aplicación en ejecución.
CREATE ROLE sto_owner LOGIN PASSWORD :'owner_password'
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;

-- Rol de la aplicación: DML bajo RLS, sin DDL ni forma de saltarse RLS.
CREATE ROLE sto_app LOGIN PASSWORD :'app_password'
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT
  CONNECTION LIMIT 50;

-- Lectura para reportes (se le asignan usuarios concretos cuando haga falta).
CREATE ROLE sto_readonly NOLOGIN
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;

CREATE DATABASE :"db_name" OWNER sto_owner ENCODING 'UTF8' TEMPLATE template0;
REVOKE ALL ON DATABASE :"db_name" FROM PUBLIC;
GRANT CONNECT ON DATABASE :"db_name" TO sto_app, sto_readonly;

\connect :"db_name"

REVOKE ALL ON SCHEMA public FROM PUBLIC;
ALTER SCHEMA public OWNER TO sto_owner;
GRANT USAGE ON SCHEMA public TO sto_app, sto_readonly;

-- Lo que sto_owner cree en adelante queda disponible, con el mínimo privilegio, para cada rol.
ALTER DEFAULT PRIVILEGES FOR ROLE sto_owner IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO sto_app;
ALTER DEFAULT PRIVILEGES FOR ROLE sto_owner IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO sto_app;
ALTER DEFAULT PRIVILEGES FOR ROLE sto_owner IN SCHEMA public
  GRANT SELECT ON TABLES TO sto_readonly;
ALTER DEFAULT PRIVILEGES FOR ROLE sto_owner
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

-- Topes por rol (§7.7); la API además fija los mismos valores al conectarse.
ALTER ROLE sto_app SET statement_timeout = '5s';
ALTER ROLE sto_app SET idle_in_transaction_session_timeout = '10s';
