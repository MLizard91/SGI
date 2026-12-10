/* =====================================================================
   Script 05: Permiso para el respaldo automático (deploy\windows\respaldo.ps1)
   La tarea programada se ejecuta como SYSTEM y se conecta con autenticación de Windows.
   Este script le da SOLO el permiso de respaldar la base SGI_Mexticacan.
   Ejecutar una vez en SSMS como administrador de SQL Server.
   ===================================================================== */
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO
USE master;
GO
IF NOT EXISTS (SELECT 1 FROM sys.server_principals WHERE name = N'NT AUTHORITY\SYSTEM')
    CREATE LOGIN [NT AUTHORITY\SYSTEM] FROM WINDOWS;
GO
USE SGI_Mexticacan;
GO
IF NOT EXISTS (SELECT 1 FROM sys.database_principals WHERE name = N'NT AUTHORITY\SYSTEM')
    CREATE USER [NT AUTHORITY\SYSTEM] FOR LOGIN [NT AUTHORITY\SYSTEM];
GO
ALTER ROLE db_backupoperator ADD MEMBER [NT AUTHORITY\SYSTEM];
GO
