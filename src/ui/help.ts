import type { View } from "../app/view-context";
import { hashForRoute } from "../app/router";
import { CATEGORIES } from "../domain/types";
import { h } from "./dom";
import { categoryIcon, icon, packIcon } from "./icons";

export const helpView: View = (ctx) => {
  const { pack, packs } = ctx.store.getState();

  const categoryGuide = h(
    "ul",
    { class: "category-guide" },
    CATEGORIES.map((category) =>
      h(
        "li",
        { class: "category-guide__item", "data-category": category },
        h(
          "div",
          { class: "category-guide__head" },
          h("span", { class: "category-guide__icon", "aria-hidden": "true" }, categoryIcon(category)),
          h("strong", { class: "category-guide__name" }, pack.categories[category].label),
          h("span", { class: "category-guide__count" }, "기본 팩 12장"),
        ),
        h("p", { class: "category-guide__intro" }, pack.categories[category].intro),
      ),
    ),
  );

  const root = h(
    "div",
    { class: "view view--help" },
    h(
      "div",
      { class: "view-bar" },
      h(
        "a",
        { class: "text-link", href: hashForRoute("home"), "data-testid": "help-home-link" },
        icon("arrow-left"),
        h("span", null, "홈으로"),
      ),
      h(
        "button",
        {
          type: "button",
          class: "btn btn--sm",
          "data-testid": "help-print",
          "data-focus-key": "help-print",
          onclick: () => window.print(),
        },
        icon("printer"),
        h("span", null, "도움말 인쇄"),
      ),
    ),
    h(
      "div",
      { class: "page-head" },
      h("p", { class: "folio" }, "오늘의 공부 운세 카드 안내"),
      h(
        "h1",
        { class: "display display--lg", "data-page-focus": "", tabindex: -1, "data-testid": "help-title" },
        "도움말",
      ),
      h("p", { class: "page-sub" }, "카드를 뽑기 전에 알아 두면 좋은 이야기예요."),
    ),
    h(
      "div",
      { class: "help-grid" },
      h(
        "section",
        { class: "panel help-panel help-panel--lead", "aria-labelledby": "help-not-fortune" },
        h("h2", { class: "panel__title", id: "help-not-fortune" }, icon("info"), "이 앱은 점술이 아니에요"),
        h(
          "p",
          null,
          "오늘의 공부 운세 카드는 사주·타로처럼 미래를 맞히는 앱이 아니에요. 48장의 카드에 담긴 공부 방법과 응원 메시지 중 오늘 한 장을 만나 작은 행동 하나를 해 보도록 돕는 도구예요.",
        ),
        h(
          "p",
          null,
          "카드에는 예측이나 길흉, 등수, 합격 여부 같은 이야기가 없어요. 오늘 안에 실제로 해 볼 수 있는 미션과 생각 질문만 담았어요.",
        ),
        h(
          "p",
          { class: "help-disclaimer" },
          icon("info"),
          h("span", null, pack.disclaimer),
        ),
      ),
      h(
        "section",
        { class: "panel help-panel help-panel--care", "aria-labelledby": "help-care" },
        h("h2", { class: "panel__title", id: "help-care" }, icon("sparkle"), "공부가 힘들게 느껴질 때"),
        h(
          "p",
          null,
          "공부가 너무 힘들게 느껴지거나 마음이 지칠 때는 혼자 참지 말고 가까운 어른이나 선생님과 이야기해 주세요. 도움을 요청하는 것은 용기 있는 일이에요.",
        ),
        h(
          "p",
          null,
          "오늘은 잠깐 쉬어 가는 카드를 골라도 괜찮아요. 카드는 어디까지나 가벼운 응원이에요.",
        ),
      ),
      h(
        "section",
        { class: "panel help-panel help-panel--wide", "aria-labelledby": "help-categories" },
        h("h2", { class: "panel__title", id: "help-categories" }, icon("grid"), "카드 네 가지 분류"),
        h(
          "p",
          null,
          "시작·집중·회복·연결, 네 분류가 있어요. 기본 팩은 분류마다 12장씩 모두 48장이고, 어떤 카드도 다른 카드보다 높거나 낮지 않아요.",
        ),
        categoryGuide,
      ),
      h(
        "section",
        { class: "panel help-panel", "aria-labelledby": "help-packs" },
        h("h2", { class: "panel__title", id: "help-packs" }, icon("book"), "카드 팩"),
        h(
          "p",
          null,
          "기본 48장과 계절 팩 4종(각 12장)이 들어 있어요. 설정에서 팩을 바꾸면 그 팩만의 덱·도감·의향을 따로 관리하고, 하루 한 장은 모든 팩을 합쳐서 지켜요.",
        ),
        h(
          "ul",
          { class: "pack-guide" },
          packs.map((item) =>
            h(
              "li",
              { class: "pack-guide__item" },
              h("span", { class: "pack-guide__icon", "aria-hidden": "true" }, icon(packIcon(item.id))),
              h(
                "span",
                { class: "pack-guide__body" },
                h(
                  "strong",
                  { class: "pack-guide__name" },
                  `${item.title} · ${item.cards.length}장`,
                ),
                h("span", { class: "pack-guide__desc" }, item.description),
              ),
            ),
          ),
        ),
      ),
      h(
        "section",
        { class: "panel help-panel", "aria-labelledby": "help-how" },
        h("h2", { class: "panel__title", id: "help-how" }, icon("book"), "이렇게 사용해요"),
        h(
          "ol",
          { class: "help-steps" },
          h(
            "li",
            null,
            h("strong", null, "하루 한 장 뽑기"),
            h(
              "p",
              null,
              "마음이 내킬 때 오늘의 카드 뽑기를 눌러요. 같은 날 다시 열면 같은 카드가 보이고, 다시 뽑기는 없어요. 팩을 바꿔도 하루 한 장은 그대로예요.",
            ),
          ),
          h(
            "li",
            null,
            h("strong", null, "미션 하나 해 보기"),
            h(
              "p",
              null,
              "카드의 오늘의 미션을 해 보고 싶으면 오늘 이 미션 해볼래요를 눌러요. 마음이 바뀌면 다시 눌러 취소할 수 있어요.",
            ),
          ),
          h(
            "li",
            null,
            h("strong", null, "다음 날 가볍게 돌아보기"),
            h(
              "p",
              null,
              "어제 해볼래요를 눌렀다면 다음 날 홈에서 해봤는지 한 번만 물어봐요. 했어요·아직이에요·건너뛰기 어떤 답이든 괜찮아요.",
            ),
          ),
          h(
            "li",
            null,
            h("strong", null, "도감 채우기"),
            h(
              "p",
              null,
              "만난 카드는 도감에 자동으로 담겨요. 팩의 카드를 모두 만나면 덱을 새로 섞어 다음 바퀴를 시작해요.",
            ),
          ),
          h(
            "li",
            null,
            h("strong", null, "우리 반 카드"),
            h(
              "p",
              null,
              "교실 프로젝터에 오늘 날짜의 학급 카드를 띄워요. 날짜가 같으면 모든 기기에서 같은 카드가 나오고, 도전 인원은 손든 학생 수만 숫자로 세요.",
            ),
          ),
        ),
      ),
      h(
        "section",
        { class: "panel help-panel", "aria-labelledby": "help-device" },
        h("h2", { class: "panel__title", id: "help-device" }, icon("info"), "기기에 대해 알아 두세요"),
        h(
          "ul",
          { class: "help-list" },
          h(
            "li",
            null,
            "뽑은 카드·도감·의향·설정은 이 기기의 브라우저 저장 공간에만 남아요. 다른 기기로 자동으로 옮겨지지 않지만, 설정의 기록 백업에서 JSON 파일로 내보내 다른 기기에서 불러올 수 있어요. 브라우저 데이터를 지우면 함께 사라져요.",
          ),
          h(
            "li",
            null,
            "날짜는 기기의 시간을 따릅니다. 기기 시간을 바꾸면 날짜가 바뀌어 카드를 더 뽑을 수 있어요.",
          ),
          h(
            "li",
            null,
            "인터넷 연결 없이도 모든 기능이 동작해요. 광고·결제·로그인이 없고, 인터넷으로 정보를 보내지 않아요.",
          ),
          h(
            "li",
            null,
            "도감과 기록은 설정 화면에서 두 번 확인한 뒤 초기화할 수 있어요. 여러 탭에서 동시에 열어 두어도 기록은 서로 맞춰져요.",
          ),
        ),
      ),
      h(
        "section",
        { class: "panel help-panel", "aria-labelledby": "help-classroom" },
        h("h2", { class: "panel__title", id: "help-classroom" }, icon("users"), "수업에서 이렇게 써 보세요"),
        h(
          "p",
          null,
          "아침 조회나 창체 시간 15분이면 충분해요. 정답을 맞히는 활동이 아니라 오늘의 작은 행동을 함께 골라 보는 시간이에요.",
        ),
        h(
          "ol",
          { class: "help-steps help-steps--class" },
          h(
            "li",
            null,
            h("strong", null, "도입 (3분) · 오늘의 카드 뽑기"),
            h(
              "p",
              null,
              "각자 기기나 교실 화면으로 오늘의 카드를 한 장 뽑아요. 카드가 없어도 우리 반 카드로 함께 시작할 수 있어요.",
            ),
          ),
          h(
            "li",
            null,
            h("strong", null, "전개 (8분) · 미션과 질문 나누기"),
            h(
              "p",
              null,
              "오늘의 미션을 해 볼 수 있는 순간을 짝과 한 가지씩 이야기해요. 생각 질문은 1분 타이머를 켜고 천천히 나눠 봐요.",
            ),
          ),
          h(
            "li",
            null,
            h("strong", null, "정리 (4분) · 우리 반 카드 질문"),
            h(
              "p",
              null,
              "우리 반 카드의 질문을 크게 띄우고, 해 보겠다고 손든 학생 수를 세어 도전 인원에 적어요. 이름은 적지 않아요.",
            ),
          ),
        ),
        h(
          "p",
          { class: "help-home-note" },
          "가정 연계: 오늘 뽑은 카드를 가족에게 보여 주고 미션 하나를 같이 해 보도록 안내해 보세요. 앱에는 학생 이름이나 개인정보가 저장되지 않아 가정에서도 안심하고 쓸 수 있어요.",
        ),
      ),
      h(
        "section",
        { class: "panel help-panel", "aria-labelledby": "help-privacy" },
        h("h2", { class: "panel__title", id: "help-privacy" }, icon("lock"), "개인정보"),
        h(
          "p",
          null,
          "이름·학교·학년·생년월일·위치를 묻지 않고 저장하지 않아요. 우리 반 카드의 도전 인원도 숫자만 세고, 누가 손들었는지는 기록하지 않아요.",
        ),
      ),
    ),
  );

  return { el: root };
};
