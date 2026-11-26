@echo off
rem AF-04-B : garde operateur QA-A. Commande refusee, rien n'est transmis.
node "%~dp0..\qa-guard.mjs" supabase %*
exit /b %ERRORLEVEL%
