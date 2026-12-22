/**
 * Windows PowerShell 5.1 helper: reads JSON lines on stdin and calls SendInput through a small C# class (C# 5, what
 * Add-Type compiles there). Commands are data: nothing from a line is evaluated.
 */
export const WINDOWS_HELPER_SCRIPT = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
public static class TesseractInput {
  [StructLayout(LayoutKind.Sequential)] struct MOUSEINPUT { public int dx, dy; public uint mouseData, dwFlags, time; public IntPtr extra; }
  [StructLayout(LayoutKind.Sequential)] struct KEYBDINPUT { public ushort vk, scan; public uint dwFlags, time; public IntPtr extra; }
  [StructLayout(LayoutKind.Explicit)] struct UNION { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; }
  [StructLayout(LayoutKind.Sequential)] struct INPUT { public uint type; public UNION u; }
  [StructLayout(LayoutKind.Sequential)] struct RECT { public int left, top, right, bottom; }
  [DllImport("user32.dll", SetLastError = true)] static extern uint SendInput(uint count, INPUT[] inputs, int size);
  [DllImport("user32.dll")] static extern int GetSystemMetrics(int index);
  [DllImport("user32.dll")] static extern uint MapVirtualKey(uint code, uint type);
  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
  [DllImport("user32.dll")] static extern bool IsWindow(IntPtr window);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr window);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr window, int command);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr window);
  [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr window, out RECT rect);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr window, int attribute, out RECT rect, int size);
  static void Send(INPUT input) {
    if (SendInput(1, new INPUT[] { input }, Marshal.SizeOf(typeof(INPUT))) == 0) throw new Win32Exception(Marshal.GetLastWin32Error());
  }
  public static void PhysicalPixels() { try { SetThreadDpiAwarenessContext(new IntPtr(-4)); } catch (EntryPointNotFoundException) { } }
  public static void Mouse(int x, int y, int data, uint flags) {
    INPUT input = new INPUT(); input.type = 0;
    input.u.mi.dx = x; input.u.mi.dy = y; input.u.mi.mouseData = unchecked((uint)data); input.u.mi.dwFlags = flags;
    Send(input);
  }
  public static void Key(int vk, uint flags) {
    INPUT input = new INPUT(); input.type = 1;
    input.u.ki.vk = (ushort)vk; input.u.ki.scan = (ushort)MapVirtualKey((uint)vk, 0); input.u.ki.dwFlags = flags;
    Send(input);
  }
  public static void Text(string text) {
    foreach (char unit in text) {
      for (uint up = 0; up <= 2; up += 2) {
        INPUT input = new INPUT(); input.type = 1; input.u.ki.scan = unit; input.u.ki.dwFlags = 4 | up;
        Send(input);
      }
    }
  }
  public static int[] Screen() { return new int[] { GetSystemMetrics(76), GetSystemMetrics(77), GetSystemMetrics(78), GetSystemMetrics(79) }; }
  public static int[] Bounds(long id) {
    IntPtr window = new IntPtr(id); RECT r;
    if (!IsWindow(window) || IsIconic(window)) return null;
    if (DwmGetWindowAttribute(window, 9, out r, 16) != 0 && !GetWindowRect(window, out r)) return null;
    return new int[] { r.left, r.top, r.right - r.left, r.bottom - r.top };
  }
  public static void Activate(long id) {
    IntPtr window = new IntPtr(id);
    if (!IsWindow(window)) return;
    if (IsIconic(window)) ShowWindow(window, 9);
    SetForegroundWindow(window);
  }
}
'@
[TesseractInput]::PhysicalPixels()
function Rect($r) { if ($null -eq $r) { $null } else { @{ x = $r[0]; y = $r[1]; width = $r[2]; height = $r[3] } } }
while ($null -ne ($line = [Console]::In.ReadLine())) {
  if (-not $line) { continue }
  $reply = @{ id = 0; ok = $true }
  try {
    $command = ConvertFrom-Json $line
    $reply.id = $command.id
    switch ($command.op) {
      'perform' {
        foreach ($a in $command.actions) {
          switch ($a.op) {
            'mouse' { [TesseractInput]::Mouse($a.x, $a.y, $a.data, $a.flags) }
            'key' { [TesseractInput]::Key($a.vk, $a.flags) }
            'text' { [TesseractInput]::Text($a.text) }
          }
        }
      }
      'screen' { $reply.rect = Rect ([TesseractInput]::Screen()) }
      'bounds' { $reply.rect = Rect ([TesseractInput]::Bounds($command.window)) }
      'activate' { [TesseractInput]::Activate($command.window) }
      default { throw 'unknown command' }
    }
  } catch { $reply.ok = $false; $reply.error = $_.Exception.Message }
  [Console]::Out.WriteLine((ConvertTo-Json $reply -Compress))
  [Console]::Out.Flush()
}
`;
