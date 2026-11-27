class NanaSkuLabel {
  const NanaSkuLabel({required this.key, required this.code, required this.printCode, required this.caption});

  final String key;
  final String code;
  final String printCode;
  final String caption;
}

class NanaSkuSet {
  const NanaSkuSet({required this.model, required this.labels});

  final String model;
  final List<NanaSkuLabel> labels;
}

String _fold(String value) {
  const from = 'áéíóúüñÁÉÍÓÚÜÑ';
  const to = 'aeiouunAEIOUUN';
  final buffer = StringBuffer();
  for (final char in value.toLowerCase().split('')) {
    final index = from.indexOf(char);
    buffer.write(index >= 0 ? to[index] : char);
  }
  return buffer.toString();
}

String _token(String value, int max) {
  final clean = _fold(value).toUpperCase().replaceAll(RegExp(r'[^A-Z0-9]'), '');
  if (clean.length <= max) return clean;
  return clean.substring(0, max);
}

String categoryToken(String name) {
  final key = _fold(name);
  final baby = key.contains('bebe');
  final girl = key.contains('nina');
  final boy = key.contains('nino');
  if (baby && girl) return 'BEBENINA';
  if (baby && boy) return 'BEBENINO';
  if (girl) return 'NINA';
  if (boy) return 'NINO';
  final token = _token(name, 16);
  return token.isEmpty ? 'GEN' : token;
}

String _printMark(String category) {
  switch (category) {
    case 'BEBENINA':
      return 'BNA';
    case 'BEBENINO':
      return 'BNO';
    case 'NINA':
      return 'NNA';
    case 'NINO':
      return 'NNO';
    default:
      return category.length < 3 ? category : category.substring(0, 3);
  }
}

String _optionKey(List<Map<String, String>> options) {
  final copy = [...options]..sort((left, right) => left['name']!.compareTo(right['name']!));
  return copy.map((option) => '${option['name']}:${option['title']}').join('|');
}

NanaSkuSet? buildProductSkus({
  required String categoryName,
  required String productName,
  required List<String> sizes,
  required List<String> colors,
  required Set<String> taken,
}) {
  final name = _token(productName, 14);
  if (name.isEmpty) return null;
  final cleanSizes = [...{for (final item in sizes.map((value) => value.trim())) if (item.isNotEmpty) item}];
  final cleanColors = [...{for (final item in colors.map((value) => value.trim())) if (item.isNotEmpty) item}];
  if (cleanSizes.isEmpty && cleanColors.isEmpty) return null;
  final category = categoryToken(categoryName);
  final sizeList = cleanSizes.isEmpty ? <String?>[null] : cleanSizes.cast<String?>();
  final colorList = cleanColors.isEmpty ? <String?>[null] : cleanColors.cast<String?>();

  for (var attempt = 1; attempt <= 30; attempt += 1) {
    var nameToken = name;
    var sizeCap = 6;
    var colorCap = 8;
    int longest() {
      final sizeLen = cleanSizes.isEmpty ? 0 : cleanSizes.map((item) => _token(item, sizeCap).length).reduce((a, b) => a > b ? a : b);
      final colorLen = cleanColors.isEmpty ? 0 : cleanColors.map((item) => _token(item, colorCap).length).reduce((a, b) => a > b ? a : b);
      return category.length + 1 + nameToken.length + (sizeLen == 0 ? 0 : sizeLen + 1) + (colorLen == 0 ? 0 : colorLen + 1);
    }
    while (longest() > 28 && nameToken.length > 4) {
      nameToken = nameToken.substring(0, nameToken.length - 1);
    }
    while (longest() > 28 && colorCap > 3) colorCap -= 1;
    while (longest() > 28 && sizeCap > 1) sizeCap -= 1;
    final suffix = attempt == 1 ? '' : '$attempt';
    if (suffix.isNotEmpty) {
      final keep = nameToken.length - suffix.length;
      nameToken = '${nameToken.substring(0, keep < 3 ? 3 : keep)}$suffix';
    }
    final model = '$category-$nameToken';
    final labels = <NanaSkuLabel>[];
    for (final color in colorList) {
      for (final size in sizeList) {
        final parts = [model];
        if (size != null) parts.add(_token(size, sizeCap).isEmpty ? 'T' : _token(size, sizeCap));
        if (color != null) parts.add(_token(color, colorCap).isEmpty ? 'C' : _token(color, colorCap));
        final options = <Map<String, String>>[
          if (color != null) {'name': 'Color', 'title': color},
          if (size != null) {'name': 'Tamaño', 'title': size},
        ];
        final shortName = nameToken.length < 4 ? nameToken : nameToken.substring(0, 4);
        final short = [
          _printMark(category),
          shortName,
          if (size != null) (_token(size, 4).isEmpty ? 'T' : _token(size, 4)),
          if (color != null) (_token(color, 3).isEmpty ? 'C' : _token(color, 3)),
        ].join('-');
        labels.add(NanaSkuLabel(
          key: _optionKey(options),
          code: parts.join('-'),
          printCode: short,
          caption: [size, color].whereType<String>().join(' · '),
        ));
      }
    }
    final codes = [model, ...labels.expand((label) => [label.code, label.printCode])];
    final unique = codes.map((code) => code.toLowerCase()).toSet();
    if (unique.length != codes.length) continue;
    if (codes.any((code) => taken.contains(code.toLowerCase()))) continue;
    return NanaSkuSet(model: model, labels: labels);
  }
  return null;
}
