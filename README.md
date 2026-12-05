# kaitisclauding

Claude Code için **KAIT** modunun marketplace reposu. Plugin'in kendisi ve ayrıntılı açıklaması: [`kait/`](kait/README.md).

## Kurulum

Claude Code içinde:

```
/plugin marketplace add sykait/kaitisclauding
/plugin install kait@kaitis
```

## Geliştirme

```
git clone https://github.com/sykait/kaitisclauding
claude plugin marketplace add ./kaitisclauding
claude plugin install kait@kaitis
```

Yerel klasörden kurulunca değişiklikler `/reload-plugins` ile hemen yüklenir.

- Testler: `claude plugin test ./kait`
- Doğrulama: `claude plugin validate .`

**Hesap kodlarını (`sk-ant-...`) asla repoya koyma.** Kodlar sadece `%USERPROFILE%\.kaitis\` içinde durur.
