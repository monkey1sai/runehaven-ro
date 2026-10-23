param(
    [string]$EditorExe = 'D:\Epic Games\UE_5.8\UE_5.8\Engine\Binaries\Win64\UnrealEditor.exe'
)
$ErrorActionPreference = 'Stop'
$repoRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..')).Path
$projectFile = Join-Path $repoRoot 'unreal\Runehaven\Runehaven.uproject'
if (-not (Test-Path -LiteralPath $EditorExe -PathType Leaf)) { throw '找不到 UnrealEditor.exe；請用 -EditorExe 指定 UE 5.8 安裝位置。' }
if (-not (Test-Path -LiteralPath (Join-Path $repoRoot 'unreal\Runehaven\Binaries\Win64\UnrealEditor-Runehaven.dll'))) { throw '請先建置 RunehavenEditor。' }
if (-not (Test-Path -LiteralPath (Join-Path $repoRoot 'unreal\Runehaven\Content\Forest\Maps\ForestEdge.umap'))) { throw '請先執行 import_unreal_forest.py 匯入林緣場景。' }
# This is the interactive game window requested by the user, not a background helper.
$arguments = '"{0}" /Game/Forest/Maps/ForestEdge -game -windowed -ResX=1280 -ResY=720 -WinX=100 -WinY=80 -NoSplash -NoP4' -f $projectFile
Start-Process -FilePath $EditorExe -ArgumentList $arguments -WorkingDirectory $repoRoot -WindowStyle Normal -PassThru | Select-Object Id,ProcessName
