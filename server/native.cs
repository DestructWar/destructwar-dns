// Windows operations for DestructWar DNS. Reading needs no special rights.
// Changing servers starts one elevated PowerShell cmdlet, built only from an adapter number and parsed IP addresses.
using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Text;
using Microsoft.Win32;

namespace DestructWar
{
    public static class Ops
    {
        public static void Register()
        {
            Host.Add("adapters", Adapters);
            Host.Add("plan", delegate(Args a) { return Command(a); });
            Host.Add("apply", Apply);
        }

        private static List<string> StaticServers(string family, string id)
        {
            var result = new List<string>();
            using (RegistryKey key = Registry.LocalMachine.OpenSubKey(@"SYSTEM\CurrentControlSet\Services\" + family + @"\Parameters\Interfaces\" + id))
            {
                string value = key == null ? null : key.GetValue("NameServer") as string;
                if (value == null) return result;
                foreach (string part in value.Split(new[] { ',', ' ' }, StringSplitOptions.RemoveEmptyEntries))
                {
                    IPAddress parsed;
                    if (IPAddress.TryParse(part, out parsed)) result.Add(parsed.ToString());
                }
            }
            return result;
        }

        private static object Adapters(Args args)
        {
            var list = new List<object>();
            foreach (NetworkInterface nic in NetworkInterface.GetAllNetworkInterfaces())
            {
                if (nic.OperationalStatus != OperationalStatus.Up || nic.NetworkInterfaceType == NetworkInterfaceType.Loopback || nic.NetworkInterfaceType == NetworkInterfaceType.Tunnel) continue;
                IPInterfaceProperties properties = nic.GetIPProperties();
                int index;
                try { index = nic.Supports(NetworkInterfaceComponent.IPv4) ? properties.GetIPv4Properties().Index : properties.GetIPv6Properties().Index; }
                catch (NetworkInformationException) { continue; }
                var servers = new List<string>();
                foreach (IPAddress server in properties.DnsAddresses) if (!server.IsIPv6SiteLocal) servers.Add(server.ToString());
                bool gateway = false;
                foreach (GatewayIPAddressInformation g in properties.GatewayAddresses) if (!g.Address.Equals(IPAddress.Any)) gateway = true;
                List<string> fixed4 = StaticServers("Tcpip", nic.Id);
                List<string> fixed6 = StaticServers("Tcpip6", nic.Id);
                list.Add(Host.Row("id", nic.Id, "index", index, "name", nic.Name, "kind", nic.NetworkInterfaceType == NetworkInterfaceType.Wireless80211 ? "Wi-Fi" : "Wired or virtual", "online", gateway, "servers", servers, "static4", fixed4, "static6", fixed6));
            }
            return list;
        }

        /// <summary>The exact cmdlets that will run. Every value is an integer or a re-formatted IP address.</summary>
        private static string Command(Args args)
        {
            int index = args.Int("index", 1, int.MaxValue);
            var quoted = new List<string>();
            foreach (string text in args.Texts("servers", 6, 64))
            {
                IPAddress address;
                if (!IPAddress.TryParse(text, out address) || text.IndexOf('%') >= 0) throw new Refused("Not an IP address");
                byte[] bytes = address.GetAddressBytes();
                if (address.Equals(IPAddress.Any) || address.Equals(IPAddress.IPv6Any) || address.Equals(IPAddress.Broadcast) || (address.AddressFamily == AddressFamily.InterNetwork ? bytes[0] >= 224 : address.IsIPv6Multicast)) throw new Refused("This address cannot be a DNS server");
                quoted.Add("'" + address + "'");
            }
            string command = "Set-DnsClientServerAddress -InterfaceIndex " + index + " -ResetServerAddresses -ErrorAction Stop";
            if (quoted.Count > 0) command += "; Set-DnsClientServerAddress -InterfaceIndex " + index + " -ServerAddresses " + string.Join(",", quoted) + " -ErrorAction Stop";
            return command;
        }

        private static object Apply(Args args)
        {
            string command = Command(args);
            var start = new ProcessStartInfo
            {
                FileName = Path.Combine(Environment.SystemDirectory, @"WindowsPowerShell\v1.0\powershell.exe"),
                Arguments = "-NoLogo -NoProfile -NonInteractive -Command \"try { " + command + "; exit 0 } catch { exit 5 }\"",
                UseShellExecute = true,
                Verb = "runas",
                WindowStyle = ProcessWindowStyle.Hidden
            };
            try
            {
                using (Process process = Process.Start(start))
                {
                    if (!process.WaitForExit(60000)) throw new Refused("Windows did not finish the change in time. Check the adapter before trying again.");
                    if (process.ExitCode != 0) throw new Refused("Windows refused the change");
                }
            }
            catch (Win32Exception e)
            {
                if (e.NativeErrorCode == 1223) throw new Refused("The administrator prompt was declined. Nothing was changed.");
                throw new Refused("The administrator prompt could not be shown");
            }
            return true;
        }
    }
}
