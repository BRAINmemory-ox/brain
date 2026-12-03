' Brain · console-less launcher.
' Starts the supervisor if needed and opens the panel in the browser.
Option Explicit

Dim fso, sh, base, exe, envFile, port, line, f, ok, http, i

Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")

base = fso.GetParentFolderName(WScript.ScriptFullName)
exe = base & "\Brain.exe"
envFile = base & "\.env"
port = "8787"

If Not fso.FileExists(exe) Then
    MsgBox "Brain.exe is missing from this folder.", 16, "Brain"
    WScript.Quit 1
End If

If Not fso.FileExists(envFile) Then
    If fso.FileExists(base & "\.env.example") Then
        fso.CopyFile base & "\.env.example", envFile, True
    End If
End If

If fso.FileExists(envFile) Then
    Set f = fso.OpenTextFile(envFile, 1)
    Do Until f.AtEndOfStream
        line = Trim(f.ReadLine)
        If Left(line, 5) = "PORT=" Then port = Trim(Mid(line, 6))
    Loop
    f.Close
End If

Function IsUp()
    Dim req
    IsUp = False
    On Error Resume Next
    Set req = CreateObject("MSXML2.XMLHTTP")
    req.Open "GET", "http://127.0.0.1:" & port & "/api/ping", False
    req.Send
    If Err.Number = 0 And req.Status = 200 Then IsUp = True
    Err.Clear
    On Error GoTo 0
End Function

ok = IsUp()

If Not ok Then
    sh.CurrentDirectory = base
    sh.Run """" & exe & """ --supervise", 0, False
    For i = 1 To 40
        WScript.Sleep 500
        If IsUp() Then
            ok = True
            Exit For
        End If
    Next
End If

On Error Resume Next
sh.Run "explorer.exe ""http://127.0.0.1:" & port & """", 1, False
If Err.Number <> 0 Then
    Err.Clear
    sh.Run "http://127.0.0.1:" & port, 1, False
End If
On Error GoTo 0

If Not ok Then
    MsgBox "Brain did not respond. Check data\logs\app-YYYY-MM-DD.log", 16, "Brain"
End If
