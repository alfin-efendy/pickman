// What the cases of design/components/typography.json cannot say.

import 'package:flutter/rendering.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pickman/pickman.dart';

import '../shared/stage.dart';

const light = PmColors.light;
const text_ = PmText.base;

final typography = find.byType(PmTypography);

void main() {
  group('variants and tones', () {
    // The expected values for each variant: (size, line, weight).
    final variants = <PmTypographyVariant, (double, double, int)>{
      PmTypographyVariant.display: (
        text_.displaySize,
        text_.displayLine,
        text_.displayWeight,
      ),
      PmTypographyVariant.title: (
        text_.titleSize,
        text_.titleLine,
        text_.titleWeight,
      ),
      PmTypographyVariant.heading: (
        text_.headingSize,
        text_.headingLine,
        text_.headingWeight,
      ),
      PmTypographyVariant.subheading: (
        text_.subheadingSize,
        text_.subheadingLine,
        text_.subheadingWeight,
      ),
      PmTypographyVariant.body: (
        text_.bodySize,
        text_.bodyLine,
        text_.bodyWeight,
      ),
      PmTypographyVariant.label: (
        text_.labelSize,
        text_.labelLine,
        text_.labelWeight,
      ),
      PmTypographyVariant.caption: (
        text_.captionSize,
        text_.captionLine,
        text_.captionWeight,
      ),
      PmTypographyVariant.captionStrong: (
        text_.captionStrongSize,
        text_.captionStrongLine,
        text_.captionStrongWeight,
      ),
      PmTypographyVariant.micro: (
        text_.microSize,
        text_.microLine,
        text_.microWeight,
      ),
      PmTypographyVariant.code: (
        text_.codeSize,
        text_.codeLine,
        text_.codeWeight,
      ),
    };

    for (final entry in variants.entries) {
      testWidgets('variant ${entry.key.name} has the right text style', (
        tester,
      ) async {
        await tester.pumpWidget(
          app(PmTypography(text: 'Test', variant: entry.key)),
        );
        final Text widget = tester.widget(find.text('Test'));
        final style = widget.style!;
        final (size, line, weight) = entry.value;
        expect(style.fontSize, size);
        expect(style.height, closeTo(line / size, 0.001));
        expect(style.fontWeight, FontWeight(weight));
      });
    }

    testWidgets('code uses the mono family', (tester) async {
      await tester.pumpWidget(
        app(PmTypography(text: 'code', variant: PmTypographyVariant.code)),
      );
      final Text widget = tester.widget(find.text('code'));
      // In tests, fonts are prefixed with `packages/pickman/`.
      expect(widget.style!.fontFamily, contains('JetBrains Mono'));
    });

    testWidgets('body uses the sans family', (tester) async {
      await tester.pumpWidget(app(PmTypography(text: 'body')));
      final Text widget = tester.widget(find.text('body'));
      expect(widget.style!.fontFamily, contains('Inter'));
    });

    final tones = <PmTypographyTone, Color>{
      PmTypographyTone.neutral: light.foreground,
      PmTypographyTone.muted: light.mutedForeground,
      PmTypographyTone.primary: light.primaryText,
      PmTypographyTone.success: light.successText,
      PmTypographyTone.warning: light.warningText,
      PmTypographyTone.destructive: light.destructiveText,
    };

    for (final entry in tones.entries) {
      testWidgets('tone ${entry.key.name} has the right colour', (
        tester,
      ) async {
        await tester.pumpWidget(
          app(PmTypography(text: 'Test', tone: entry.key)),
        );
        final Text widget = tester.widget(find.text('Test'));
        expect(widget.style!.color, entry.value);
      });
    }
  });

  group('heading level', () {
    testWidgets('with level it is a heading of that level', (tester) async {
      final semantics = tester.ensureSemantics();
      for (var level = 1; level <= 6; level++) {
        await tester.pumpWidget(
          app(PmTypography(text: 'Welcome', level: level)),
        );
        final data = announcedAs(tester, 'Welcome');
        expect(data.headingLevel, level);
        expect(data.flagsCollection.isHeader, isTrue);
      }
      semantics.dispose();
    });

    testWidgets('without level it is plain text', (tester) async {
      final semantics = tester.ensureSemantics();
      await tester.pumpWidget(app(PmTypography(text: 'Hello world')));
      final node = tester.getSemantics(find.text('Hello world'));
      // ignore: deprecated_member_use
      expect(node.hasFlag(SemanticsFlag.isHeader), isFalse);
      semantics.dispose();
    });
  });

  group('maxLines', () {
    testWidgets(
      'with maxLines 2 and a long text, the second line ends with an ellipsis',
      (tester) async {
        tester.view
          ..physicalSize = const Size(200, 400)
          ..devicePixelRatio = 1;
        addTearDown(tester.view.reset);
        const long =
            'This is a very long text that should be truncated after two lines. '
            'It keeps going and going and going to overflow.';
        await tester.pumpWidget(
          app(
            SizedBox(width: 180, child: PmTypography(text: long, maxLines: 2)),
          ),
        );
        final text = tester.renderObject<RenderParagraph>(find.text(long));
        expect(text.didExceedMaxLines, isTrue);
        expect(text.overflow, TextOverflow.ellipsis);
        expect(text.size.height, 2 * text_.bodyLine);
      },
    );

    testWidgets('a screen reader gets the whole text when maxLines is set', (
      tester,
    ) async {
      final semantics = tester.ensureSemantics();
      tester.view
        ..physicalSize = const Size(200, 400)
        ..devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      const long =
          'This is a long text that is clamped but still readable by assistive technology.';
      await tester.pumpWidget(
        app(SizedBox(width: 180, child: PmTypography(text: long, maxLines: 2))),
      );
      final node = tester.getSemantics(find.byType(PmTypography));
      expect(node.label, long);
      semantics.dispose();
    });
  });

  group('width', () {
    testWidgets('Typography is as wide as its text', (tester) async {
      await tester.pumpWidget(app(PmTypography(text: 'Short')));
      // Typography should not fill the parent width; it wraps to its text.
      final rect = tester.getRect(typography);
      // Its width should be modest, far from the 800 of the app.
      expect(rect.width, lessThan(200));
    });
  });

  group('text cannot be selected', () {
    testWidgets('text is not selectable in Flutter (D90)', (tester) async {
      await tester.pumpWidget(app(PmTypography(text: 'Some text')));
      // A plain Text widget, not an editable one.
      expect(find.byType(Text), findsOneWidget);
      expect(find.byType(EditableText), findsNothing);
    });
  });
}
