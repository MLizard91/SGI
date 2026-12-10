/* =====================================================================
   Script 04: Usuario de SQL Server para la API (producción)
   La API NO debe conectarse con "sa". Este script crea un inicio de sesión
   que solo puede leer, escribir y ejecutar procedimientos en SGI_Mexticacan.

   Cómo ejecutarlo:
   1. Cambia la contraseña en la línea :setvar de abajo (larga y única).
      Es la misma que irá en DB_PASSWORD del archivo backend\.env
   2. En SSMS: menú Consulta → Modo SQLCMD, y ejecuta (F5).
      O desde PowerShell: sqlcmd -S localhost -E -C -i .\database\04_usuario_aplicacion.sql
   3. Después de ejecutarlo, regresa la línea a su valor de ejemplo para no
      dejar la contraseña guardada en el archivo.
   ===================================================================== */
:on error exit
:setvar PasswordApp "CAMBIA-ESTA-CLAVE-por-una-larga-y-unica"

IF N'$(PasswordApp)' = N'CAMBIA-ESTA-CLAVE-por-una-larga-y-unica'
    RAISERROR(N'Cambia la contraseña en la línea :setvar antes de ejecutar el script.', 16, 1);
GO

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

USE master;
GO
IF NOT EXISTS (SELECT 1 FROM sys.server_principals WHERE name = N'sgi_app')
    CREATE LOGIN sgi_app WITH PASSWORD = N'$(PasswordApp)', CHECK_POLICY = ON, DEFAULT_DATABASE = SGI_Mexticacan;
ELSE
    ALTER LOGIN sgi_app WITH PASSWORD = N'$(PasswordApp)';
GO

USE SGI_Mexticacan;
GO
IF NOT EXISTS (SELECT 1 FROM sys.database_principals WHERE name = N'sgi_app')
    CREATE USER sgi_app FOR LOGIN sgi_app;
GO
ALTER ROLE db_datareader ADD MEMBER sgi_app;   -- leer tablas
ALTER ROLE db_datawriter ADD MEMBER sgi_app;   -- insertar, actualizar y borrar registros
GRANT EXECUTE ON SCHEMA::dbo TO sgi_app;       -- ejecutar los procedimientos almacenados
GO
-- No se otorgan permisos para crear, modificar o borrar tablas (DDL) ni sobre otras bases.
