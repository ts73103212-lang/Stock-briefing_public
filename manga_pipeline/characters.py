"""登場人物の正式な呼び名（漫画・候補・解説で使う名前）と、使ってはいけない旧名。

キー（corgi / mirai / gonda / kuro）は設定画・コードの識別子で、表示名とは別。
2026-11-29 に先輩の名前を「ゴンダ」から「ダイスケ」に変更（キーは gonda のまま）。
2026-12-01 ユーザー判断で、呼び名を下の4つに統一。
"""
from __future__ import annotations

NAMES = {
    "corgi": "コーギー先生",
    "mirai": "ミライちゃん",
    "gonda": "ダイスケ先輩",
    "kuro": "クロさん",
}

OLD_NAMES = ("ゴンダ",)


def old_name_problems(text: str) -> list[str]:
    """旧名が含まれていれば、1件1行の問題文を返す。"""
    if not isinstance(text, str):
        return []
    return [f"旧名「{old}」が残っている（正しくは「{NAMES['gonda']}」）"
            for old in OLD_NAMES if old in text]
