package router

import (
	"bytes"
	"html/template"
	"io/fs"
	"strings"
	"testing"

	"github.com/v03413/bepusdt/static"
)

func TestModernCheckoutTemplateIsEmbedded(t *testing.T) {
	checkout, err := readCheckoutInfoFromFS(static.Checkout, "checkout/modern")
	if err != nil {
		t.Fatalf("read modern checkout info: %v", err)
	}
	if checkout.Name == "" || checkout.Author == "" || checkout.Desc == "" {
		t.Fatalf("modern checkout.json is incomplete: %+v", checkout)
	}

	tmpl := template.New("default")
	if !registerTemplatesFromFS(tmpl, static.Checkout, "checkout/modern", "modern") {
		t.Fatal("modern checkout template was not registered")
	}
	view := tmpl.Lookup("modern/checkout.html")
	if view == nil {
		t.Fatal("modern checkout template was not registered under expected name")
	}

	var out bytes.Buffer
	if err := view.Execute(&out, map[string]any{"trade_id": "T123<x>"}); err != nil {
		t.Fatalf("execute modern checkout template: %v", err)
	}
	if !strings.Contains(out.String(), `data-trade-id="T123&lt;x&gt;"`) {
		t.Fatal("trade_id should be injected (and escaped) into #app[data-trade-id]")
	}

	for _, asset := range []string{
		"checkout/modern/assets/css/checkout.css",
		"checkout/modern/assets/js/checkout.js",
		"checkout/modern/assets/js/jquery.min.js",
		"checkout/modern/assets/js/jquery.qrcode.min.js",
		"checkout/modern/assets/img/bepusdt.svg",
		"checkout/modern/assets/web3icons/token/USDT.svg",
		"checkout/modern/assets/web3icons/network/tron.svg",
	} {
		if _, err := fs.Stat(static.Checkout, asset); err != nil {
			t.Errorf("missing embedded asset %s: %v", asset, err)
		}
	}
}
