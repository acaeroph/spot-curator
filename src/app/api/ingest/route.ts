import { NextRequest, NextResponse } from "next/server";
import { parseSocialContent } from "@/lib/parser";

function extractMetaTag(html: string, property: string): string | undefined {
  const regex = new RegExp(
    `<meta[^>]+(?:property|name)=["']${property}["'][^>]+content=["']([^"']+)["']`,
    "i"
  );
  const altRegex = new RegExp(
    `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${property}["']`,
    "i"
  );
  const match = html.match(regex) || html.match(altRegex);
  return match?.[1]?.trim();
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const url = typeof body.url === "string" ? body.url.trim() : "";
    const rawText = typeof body.rawText === "string" ? body.rawText.trim() : "";

    if (!url && !rawText) {
      return NextResponse.json(
        { error: "샤오홍슈/인스타그램 링크 또는 복사한 게시물 텍스트를 입력해 주세요." },
        { status: 400 }
      );
    }

    let ogTitle: string | undefined;
    let ogDescription: string | undefined;
    let ogImage: string | undefined;
    let fetchNotice: string | undefined;

    if (url && /^https?:\/\//i.test(url)) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 4500);
        const res = await fetch(url, {
          signal: controller.signal,
          headers: {
            "User-Agent":
              "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
            "Accept-Language": "ko-KR,ko;q=0.9,zh-CN;q=0.8,en;q=0.7",
          },
        });
        clearTimeout(timeout);

        if (res.ok) {
          const html = await res.text();
          ogTitle = extractMetaTag(html, "og:title");
          ogDescription = extractMetaTag(html, "og:description") || extractMetaTag(html, "description");
          ogImage = extractMetaTag(html, "og:image");
          if (!ogTitle && !ogDescription) {
            fetchNotice =
              "플랫폼 로그인 정책으로 자동 메타데이터 추출이 제한되었습니다. 복사한 원문을 함께 붙여넣으면 더 정확하게 정리됩니다.";
          }
        } else {
          fetchNotice =
            "플랫폼 접근 제한으로 원문을 직접 읽지 못했습니다. 아래 정리 내용을 수정하거나 원문을 붙여넣어 주세요.";
        }
      } catch {
        fetchNotice =
          "외부 링크 자동 읽기가 시간 초과되었거나 차단되었습니다. 원문 텍스트 기반 정리 결과를 확인·보완해 주세요.";
      }
    }

    const draft = parseSocialContent({
      url,
      rawText,
      ogTitle,
      ogDescription,
      ogImage,
      fetchNotice,
    });

    return NextResponse.json({ draft });
  } catch {
    return NextResponse.json({ error: "정보 정리 중 오류가 발생했습니다." }, { status: 500 });
  }
}
