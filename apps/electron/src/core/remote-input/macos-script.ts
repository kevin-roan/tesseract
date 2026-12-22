/**
 * JXA helper (`osascript -l JavaScript`): reads JSON lines on stdin and posts Quartz events. Commands are data: nothing
 * from a line is evaluated.
 */
export const MAC_HELPER_SCRIPT = String.raw`
ObjC.import('Foundation');
ObjC.import('AppKit');
ObjC.import('CoreGraphics');
ObjC.bindFunction('CGEventCreateScrollWheelEvent2', ['id', ['id', 'uint32', 'uint32', 'int32', 'int32', 'int32']]);
ObjC.bindFunction('CGEventKeyboardSetUnicodeString', ['void', ['id', 'unsigned long', 'void *']]);

var HID = 0;
var UTF16_LE = 0x94000100;
var DOWN = { left: 1, right: 3, middle: 25 };
var UP = { left: 2, right: 4, middle: 26 };
var DRAG = { left: 6, right: 7, middle: 27 };
var NUMBER = { left: 0, right: 1, middle: 2 };
var FLAGS = { 59: 0x40000, 58: 0x80000, 56: 0x20000, 55: 0x100000 };
var flags = 0;
var held = null;
var out = $.NSFileHandle.fileHandleWithStandardOutput;

function reply(value) {
  out.writeData($(JSON.stringify(value) + '\n').dataUsingEncoding($.NSUTF8StringEncoding));
}

function post(event) {
  $.CGEventSetFlags(event, flags);
  $.CGEventPost(HID, event);
}

function mouse(type, action, button, count) {
  var event = $.CGEventCreateMouseEvent($(), type, { x: action.x, y: action.y }, NUMBER[button]);
  if (count) $.CGEventSetIntegerValueField(event, 1, count);
  post(event);
}

function typeText(text) {
  var units = $(text).length;
  for (var start = 0; start < units; ) {
    var size = Math.min(16, units - start);
    var last = text.charCodeAt(start + size - 1);
    if (size > 1 && start + size < units && last >= 0xd800 && last <= 0xdbff) size -= 1;
    var data = $(text.slice(start, start + size)).dataUsingEncoding(UTF16_LE);
    [true, false].forEach(function (down) {
      var event = $.CGEventCreateKeyboardEvent($(), 0, down);
      $.CGEventKeyboardSetUnicodeString(event, size, data.bytes);
      $.CGEventSetFlags(event, 0);
      $.CGEventPost(HID, event);
    });
    start += size;
  }
}

function perform(action) {
  if (action.op === 'move') {
    mouse(held ? DRAG[held] : 5, action, held || 'left', 0);
  } else if (action.op === 'button') {
    held = action.down ? action.button : null;
    mouse((action.down ? DOWN : UP)[action.button], action, action.button, action.count);
  } else if (action.op === 'scroll') {
    post($.CGEventCreateScrollWheelEvent2($(), 1, 2, -action.dy, -action.dx, 0));
  } else if (action.op === 'key') {
    var flag = FLAGS[action.code];
    if (flag) flags = action.down ? flags | flag : flags & ~flag;
    post($.CGEventCreateKeyboardEvent($(), action.code, action.down));
  } else if (action.op === 'text') {
    typeText(action.text);
  }
}

function windowInfo(id) {
  var list = ObjC.deepUnwrap(ObjC.castRefToObject($.CGWindowListCopyWindowInfo(8, id)));
  return list && list.length ? list[0] : null;
}

function handle(command) {
  if (command.op === 'perform') {
    command.actions.forEach(perform);
    return {};
  }
  var info = windowInfo(command.window);
  if (command.op === 'bounds') {
    var b = info && info.kCGWindowBounds;
    return { rect: b ? { x: b.X, y: b.Y, width: b.Width, height: b.Height } : null };
  }
  if (command.op === 'activate') {
    if (info) $.NSRunningApplication.runningApplicationWithProcessIdentifier(info.kCGWindowOwnerPID).activateWithOptions(2);
    return {};
  }
  throw new Error('unknown command');
}

function run() {
  var input = $.NSFileHandle.fileHandleWithStandardInput;
  var buffer = '';
  for (;;) {
    var chunk = input.availableData;
    if (chunk.length == 0) return;
    buffer += $.NSString.alloc.initWithDataEncoding(chunk, $.NSUTF8StringEncoding).js;
    var lines = buffer.split('\n');
    buffer = lines.pop();
    lines.forEach(function (line) {
      if (!line) return;
      var id = 0;
      try {
        var command = JSON.parse(line);
        id = command.id;
        var result = handle(command);
        result.id = id;
        result.ok = true;
        reply(result);
      } catch (error) {
        reply({ id: id, ok: false, error: String(error) });
      }
    });
  }
}
`;
