import 'dart:async';
import 'dart:io';
import 'dart:typed_data';

import 'package:flutter_blue_plus/flutter_blue_plus.dart';
import 'package:image/image.dart' as img;
import 'package:permission_handler/permission_handler.dart';

import '../domain/nana_sku.dart';

const _service = 'ff00';
const _write = 'ff02';
const _flow = 'ff03';
const _width = 384;
const _height = 240;
const _centerShift = 18;

const _patterns = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
];

List<int> _modules(String value) {
  final values = <int>[104];
  for (final unit in value.codeUnits) {
    if (unit < 32 || unit > 126) {
      throw Exception('El código “$value” tiene un carácter que no entra en la etiqueta.');
    }
    values.add(unit - 32);
  }
  var checksum = values.first;
  for (var index = 1; index < values.length; index += 1) {
    checksum += index * values[index];
  }
  values.add(checksum % 103);
  values.add(106);
  final modules = <int>[];
  for (var quiet = 0; quiet < 10; quiet += 1) {
    modules.add(0);
  }
  for (final symbol in values) {
    var bar = true;
    for (final width in _patterns[symbol].split('')) {
      final count = int.parse(width);
      for (var step = 0; step < count; step += 1) {
        modules.add(bar ? 1 : 0);
      }
      bar = !bar;
    }
  }
  for (var quiet = 0; quiet < 10; quiet += 1) {
    modules.add(0);
  }
  return modules;
}

Uint8List _raster(NanaSkuLabel label) {
  final canvas = img.Image(width: _width, height: _height);
  img.fill(canvas, color: img.ColorRgb8(255, 255, 255));
  final modules = _modules(label.code);
  final moduleWidth = ((_width - 24) / modules.length).floor().clamp(1, 4);
  final barcodeWidth = moduleWidth * modules.length;
  var x = ((_width - barcodeWidth) / 2).floor();
  final room = _width - 6 - (x + barcodeWidth);
  if (room > 0) x += _centerShift < room ? _centerShift : room;
  if (x < 0) x = 0;
  if (x + barcodeWidth > _width) x = _width - barcodeWidth;
  const top = 28;
  const barHeight = 120;
  final black = img.ColorRgb8(0, 0, 0);
  for (final bit in modules) {
    if (bit == 1) {
      img.fillRect(canvas, x1: x, y1: top, x2: x + moduleWidth - 1, y2: top + barHeight, color: black);
    }
    x += moduleWidth;
  }
  final textX = ((_width - barcodeWidth) / 2).floor() + _centerShift;
  img.drawString(canvas, label.code, font: img.arial24, x: textX, y: 162, color: black);
  img.drawString(canvas, label.caption, font: img.arial24, x: textX, y: 196, color: black);
  final bytesPerRow = _width ~/ 8;
  final raster = Uint8List(bytesPerRow * _height);
  for (var y = 0; y < _height; y += 1) {
    for (var px = 0; px < _width; px += 1) {
      final pixel = canvas.getPixel(px, y);
      final luma = pixel.r * 0.3 + pixel.g * 0.59 + pixel.b * 0.11;
      if (luma < 160) raster[y * bytesPerRow + (px >> 3)] |= 0x80 >> (px & 7);
    }
  }
  return raster;
}

Uint8List _job(Uint8List compressed, int index) {
  final bytesPerRow = _width ~/ 8;
  final header = BytesBuilder(copy: false)
    ..add([0x1f, 0x10, (bytesPerRow >> 8) & 0xff, bytesPerRow & 0xff, (_height >> 8) & 0xff, _height & 0xff])
    ..add(_uint32(compressed.length))
    ..add(compressed);
  final builder = BytesBuilder(copy: false);
  if (index == 0) {
    builder
      ..add([0x1f, 0xb2, 0x00])
      ..add([0x1f, 0x80, 0x01, 0x20])
      ..add([0x1f, 0x70, 0x01, 0x08]);
  }
  builder
    ..add([0x1f, 0xc0, 0x01, 0x00])
    ..add([0x1f, 0x11, 0x51])
    ..add(header.toBytes())
    ..add([0x1f, 0xc0, 0x01, 0x01])
    ..add([0x1f, 0x11, 0x50]);
  return builder.toBytes();
}

Uint8List _uint32(int value) {
  final data = ByteData(4)..setUint32(0, value);
  return data.buffer.asUint8List();
}

Future<void> printNanaLabels(List<NanaSkuLabel> labels) async {
  if (labels.isEmpty) throw Exception('No hay etiquetas para imprimir.');
  await [Permission.bluetoothScan, Permission.bluetoothConnect].request();
  if (FlutterBluePlus.adapterStateNow != BluetoothAdapterState.on) {
    throw Exception('Enciende el Bluetooth del celular.');
  }
  BluetoothDevice? match;
  final sub = FlutterBluePlus.scanResults.listen((results) {
    for (final result in results) {
      final name = result.device.platformName.isNotEmpty ? result.device.platformName : result.advertisementData.advName;
      if (name.toUpperCase().contains('P50')) match = result.device;
    }
  });
  await FlutterBluePlus.startScan(timeout: const Duration(seconds: 8));
  await FlutterBluePlus.isScanning.where((scanning) => !scanning).first;
  await sub.cancel();
  final device = match;
  if (device == null) throw Exception('No encontré la P50S. Enciéndela y acércala.');
  await device.connect(timeout: const Duration(seconds: 8));
  final services = await device.discoverServices();
  BluetoothCharacteristic? write;
  BluetoothCharacteristic? flow;
  for (final service in services) {
    if (!service.uuid.str.toLowerCase().contains(_service)) continue;
    for (final characteristic in service.characteristics) {
      final id = characteristic.uuid.str.toLowerCase();
      if (id.contains(_write)) write = characteristic;
      if (id.contains(_flow)) flow = characteristic;
    }
  }
  if (write == null) {
    await device.disconnect();
    throw Exception('La impresora no aceptó la conexión.');
  }
  var credits = 0;
  StreamSubscription<List<int>>? notify;
  if (flow != null) {
    await flow.setNotifyValue(true);
    notify = flow.onValueReceived.listen((value) {
      if (value.length >= 2 && value[0] == 0x01) {
        credits = value[1] == 0x04 ? 4 : credits + value[1];
      }
    });
  }
  try {
    for (var index = 0; index < labels.length; index += 1) {
      final compressed = Uint8List.fromList(ZLibCodec(level: 6, windowBits: 10).encode(_raster(labels[index])));
      final job = _job(compressed, index);
      for (var offset = 0; offset < job.length; offset += 90) {
        final end = offset + 90 > job.length ? job.length : offset + 90;
        final started = DateTime.now();
        while (flow != null && credits <= 0 && DateTime.now().difference(started).inMilliseconds < 2500) {
          await Future<void>.delayed(const Duration(milliseconds: 40));
        }
        if (credits > 0) credits -= 1;
        await write.write(job.sublist(offset, end), withoutResponse: write.properties.writeWithoutResponse);
        await Future<void>.delayed(const Duration(milliseconds: 30));
      }
      if (index < labels.length - 1) await Future<void>.delayed(const Duration(milliseconds: 2000));
    }
  } finally {
    await notify?.cancel();
    await device.disconnect();
  }
}
