@echo off
rem Starts the year-in-review page in a minimized window and opens it. Close that window to stop.
cd /d "%~dp0"
start "Year Review" /min python run.py --open
